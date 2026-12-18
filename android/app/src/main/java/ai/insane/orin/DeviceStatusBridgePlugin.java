package ai.insane.orin;

import android.app.ActivityManager;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import org.json.JSONObject;

@CapacitorPlugin(name = "DeviceStatusBridge")
public class DeviceStatusBridgePlugin extends Plugin {
    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        Integer battery = batteryPercent();
        result.put("batteryPercent", battery == null ? JSONObject.NULL : battery);
        result.put("charging", isCharging());
        Integer signal = wifiSignalDbm();
        result.put("signalDbm", signal == null ? JSONObject.NULL : signal);
        Double downlink = networkDownlinkMbps();
        result.put("networkDownlinkMbps", downlink == null ? JSONObject.NULL : downlink);
        result.put("cpuCores", Runtime.getRuntime().availableProcessors());
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        ActivityManager manager = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        if (manager != null) {
            manager.getMemoryInfo(memory);
            if (memory.totalMem > 0) {
                result.put("ramTotalMb", memory.totalMem / (1024 * 1024));
                result.put("ramUsedMb", Math.max(0, (memory.totalMem - memory.availMem) / (1024 * 1024)));
            } else {
                result.put("ramTotalMb", JSONObject.NULL);
                result.put("ramUsedMb", JSONObject.NULL);
            }
        } else {
            result.put("ramTotalMb", JSONObject.NULL);
            result.put("ramUsedMb", JSONObject.NULL);
        }
        result.put("source", "native");
        call.resolve(result);
    }

    private Integer batteryPercent() {
        BatteryManager battery = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
        if (battery == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return null;
        int value = battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        return value < 0 || value > 100 ? null : value;
    }

    private boolean isCharging() {
        android.content.IntentFilter filter = new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED);
        android.content.Intent status = getContext().registerReceiver(null, filter);
        if (status == null) return false;
        int plugged = status.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, -1);
        return plugged == android.os.BatteryManager.BATTERY_PLUGGED_AC || plugged == android.os.BatteryManager.BATTERY_PLUGGED_USB || plugged == android.os.BatteryManager.BATTERY_PLUGGED_WIRELESS;
    }

    @SuppressWarnings("deprecation")
    private Integer wifiSignalDbm() {
        try {
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            WifiInfo info = wifi == null ? null : wifi.getConnectionInfo();
            if (info == null) return null;
            int rssi = info.getRssi();
            return rssi >= 0 || rssi <= -120 ? null : rssi;
        } catch (Exception ignored) { return null; }
    }

    private Double networkDownlinkMbps() {
        ConnectivityManager connectivity = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivity == null) return null;
        Network network = connectivity.getActiveNetwork();
        NetworkCapabilities caps = network == null ? null : connectivity.getNetworkCapabilities(network);
        if (caps == null) return null;
        int kbps = caps.getLinkDownstreamBandwidthKbps();
        return kbps > 0 ? kbps / 1000.0 : null;
    }
}
