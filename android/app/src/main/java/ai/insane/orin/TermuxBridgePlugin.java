package ai.insane.orin;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

/**
 * Native boundary for the real Termux runtime.
 * Termux must be installed separately and configured with allow-external-apps=true.
 * The app manifest requests com.termux.permission.RUN_COMMAND.
 *
 * Commands are not prefix-allowlisted because the product runs user supplied
 * CLI agents. Risky commands show a native confirmation dialog, and the bridge
 * enforces a command size limit, an execution timeout that terminates the
 * process group, bounded output and the Termux permission.
 */
@CapacitorPlugin(name = "TermuxBridge")
public class TermuxBridgePlugin extends Plugin {
    private static final int MAX_COMMAND_LENGTH = 8192;
    private static final int MAX_OUTPUT_CHARS = 200_000;
    private static final long TIMEOUT_MS = 120_000;
    private static final String TERMUX_PERMISSION = "com.termux.permission.RUN_COMMAND";
    private static final AtomicInteger NEXT_ID = new AtomicInteger(1000);
    private static final Map<Integer, PluginCall> CALLS = new ConcurrentHashMap<>();
    private static final Map<Integer, Runnable> TIMEOUTS = new ConcurrentHashMap<>();
    private static final Handler TIMEOUT_HANDLER = new Handler(Looper.getMainLooper());
    private static final Pattern RISKY_COMMAND = Pattern.compile(
        "(^|[;&|()\\s])rm(\\s|$)|\\bgit\\s+push\\b|\\bgit\\s+reset\\s+--hard\\b|\\bgit\\s+clean\\s+-[a-zA-Z]*f|" +
        "\\bsudo\\b|(^|[;&|()\\s])su(\\s|$)|\\bdd\\s+if=|\\bmkfs\\b|\\bchmod\\s+-R\\s+777\\b|\\bchown\\s+-R\\b|" +
        "\\bpkill\\b|\\bkillall\\b|\\bpm\\s+uninstall\\b|\\bsettings\\s+put\\b|" +
        "(\\bcurl\\b|\\bwget\\b)[^|;&|]*\\|\\s*(ba)?sh\\b|[>]\\s*/dev/",
        Pattern.CASE_INSENSITIVE
    );

    @PluginMethod
    public void runCommand(PluginCall call) {
        String command = call.getString("command", "").trim();
        String cwd = call.getString("cwd", "~").trim();
        String shell = call.getString("shell", "bash").trim().toLowerCase(Locale.ROOT);
        if (command.isEmpty()) {
            call.reject("Command is empty");
            return;
        }
        if (command.length() > MAX_COMMAND_LENGTH) {
            call.reject("Command is too long (max " + MAX_COMMAND_LENGTH + " characters)");
            return;
        }
        if (!"bash".equals(shell) && !"sh".equals(shell)) {
            call.reject("Unsupported shell");
            return;
        }
        if (!isTermuxInstalled()) {
            call.reject("Termux is not installed");
            return;
        }
        if (ContextCompat.checkSelfPermission(getContext(), TERMUX_PERMISSION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Termux RUN_COMMAND permission was not granted");
            return;
        }

        call.setKeepAlive(true);
        if (isRiskyCommand(command)) {
            Activity activity = getActivity();
            if (activity == null) {
                call.reject("No active activity for confirmation");
                return;
            }
            activity.runOnUiThread(() -> {
                if (activity.isFinishing() || activity.isDestroyed()) {
                    resolveCancelled(call);
                    return;
                }
                new AlertDialog.Builder(activity)
                    .setTitle("Potvrdit rizikový příkaz")
                    .setMessage("Orin chce v Termuxu spustit:\n\n" + preview(command))
                    .setPositiveButton("Spustit", (dialog, which) -> dispatchCommand(call, command, cwd, shell))
                    .setNegativeButton("Zrušit", (dialog, which) -> resolveCancelled(call))
                    .setOnCancelListener(dialog -> resolveCancelled(call))
                    .show();
            });
            return;
        }
        dispatchCommand(call, command, cwd, shell);
    }

    private void dispatchCommand(PluginCall call, String command, String cwd, String shell) {
        int executionId = NEXT_ID.incrementAndGet();
        CALLS.put(executionId, call);

        String shellBinary = "/data/data/com.termux/files/usr/bin/" + shell;
        String innerFlag = "bash".equals(shell) ? "-lc" : "-c";
        String pidFile = "$HOME/.orin/exec-" + executionId + ".pid";
        String wrapper =
            "set -m; umask 077; mkdir -p \"$HOME/.orin\"; pidfile=\"$1\"; rm -f \"$pidfile\"; " +
            "\"$2\" " + innerFlag + " \"$3\" & child=$!; echo \"$child\" > \"$pidfile\"; " +
            "trap 'rm -f \"$pidfile\"' EXIT; wait \"$child\"; code=$?; rm -f \"$pidfile\"; exit \"$code\"";

        Intent intent = new Intent("com.termux.RUN_COMMAND");
        intent.setClassName("com.termux", "com.termux.app.RunCommandService");
        intent.putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash");
        intent.putExtra(
            "com.termux.RUN_COMMAND_ARGUMENTS",
            new String[]{"-lc", wrapper, "orin", pidFile, shellBinary, command}
        );
        intent.putExtra("com.termux.RUN_COMMAND_WORKDIR", normalizeWorkdir(cwd));
        intent.putExtra("com.termux.RUN_COMMAND_BACKGROUND", true);
        intent.putExtra("com.termux.RUN_COMMAND_SESSION_ACTION", "0");
        intent.putExtra("com.termux.RUN_COMMAND_COMMAND_LABEL", "Orin");
        intent.putExtra("com.termux.RUN_COMMAND_COMMAND_DESCRIPTION", "Command requested by the Orin workspace.");

        Intent resultIntent = new Intent(getContext(), TermuxResultReceiver.class);
        resultIntent.putExtra(TermuxResultReceiver.EXTRA_EXECUTION_ID, executionId);
        // Termux writes its result into this PendingIntent, so it must stay
        // mutable on Android 12+. FLAG_ONE_SHOT limits reuse.
        int flags = PendingIntent.FLAG_ONE_SHOT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
        PendingIntent pendingIntent = PendingIntent.getBroadcast(getContext(), executionId, resultIntent, flags);
        intent.putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", pendingIntent);

        Runnable timeout = () -> {
            if (CALLS.remove(executionId) == null) return;
            TIMEOUTS.remove(executionId);
            killExecution(executionId);
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("stdout", "");
            result.put("stderr", "");
            result.put("code", -1);
            result.put("reason", "Termux command timed out after " + (TIMEOUT_MS / 1000) + "s and was terminated");
            call.resolve(result);
        };
        TIMEOUTS.put(executionId, timeout);
        TIMEOUT_HANDLER.postDelayed(timeout, TIMEOUT_MS);

        try {
            getContext().startService(intent);
        } catch (Exception error) {
            CALLS.remove(executionId);
            clearTimeout(executionId);
            call.reject("Unable to start Termux", error);
        }
    }

    private void killExecution(int executionId) {
        String kill = "pidfile=\"$HOME/.orin/exec-" + executionId + ".pid\"; " +
            "if [ -f \"$pidfile\" ]; then pid=$(cat \"$pidfile\" 2>/dev/null); " +
            "if [ -n \"$pid\" ]; then kill -TERM -- -\"$pid\" 2>/dev/null || kill -TERM \"$pid\" 2>/dev/null || true; fi; " +
            "rm -f \"$pidfile\"; fi";
        TermuxCommandSender.send(getContext(), kill, null);
    }

    private void resolveCancelled(PluginCall call) {
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("stdout", "");
        result.put("stderr", "");
        result.put("code", -1);
        result.put("reason", "Rizikový příkaz nebyl potvrzen uživatelem");
        call.resolve(result);
    }

    private static boolean isRiskyCommand(String command) {
        return RISKY_COMMAND.matcher(command).find();
    }

    private static String preview(String command) {
        String singleLine = command.replaceAll("\\s+", " ").trim();
        if (singleLine.length() <= 300) return singleLine;
        return singleLine.substring(0, 300) + "…";
    }

    private boolean isTermuxInstalled() {
        try {
            getContext().getPackageManager().getPackageInfo("com.termux", 0);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private String normalizeWorkdir(String cwd) {
        if (cwd.isEmpty() || cwd.equals("~")) return "/data/data/com.termux/files/home";
        if (cwd.startsWith("/")) return cwd;
        return "/data/data/com.termux/files/home/" + cwd;
    }

    private static String bounded(String value) {
        if (value == null) return "";
        if (value.length() <= MAX_OUTPUT_CHARS) return value;
        return value.substring(0, MAX_OUTPUT_CHARS) + "\n… output truncated at " + MAX_OUTPUT_CHARS + " characters";
    }

    private static void clearTimeout(int executionId) {
        Runnable pending = TIMEOUTS.remove(executionId);
        if (pending != null) TIMEOUT_HANDLER.removeCallbacks(pending);
    }

    static void resolveCommand(int executionId, String stdout, String stderr, int exitCode, String error) {
        clearTimeout(executionId);
        PluginCall call = CALLS.remove(executionId);
        if (call == null) return;
        JSObject result = new JSObject();
        result.put("ok", error == null && exitCode == 0);
        result.put("stdout", bounded(stdout));
        result.put("stderr", bounded(stderr));
        result.put("code", exitCode);
        if (error != null) result.put("reason", error);
        call.resolve(result);
    }
}
