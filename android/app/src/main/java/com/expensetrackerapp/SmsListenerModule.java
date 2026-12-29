package com.expensetrackerapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telephony.SmsManager;
import android.telephony.SmsMessage;

import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.ArrayList;

public class SmsListenerModule extends ReactContextBaseJavaModule {
    private final ReactApplicationContext reactContext;
    private boolean receiverRegistered = false;

    public SmsListenerModule(ReactApplicationContext context) {
        super(context);
        this.reactContext = context;
        registerSMSReceiver();
    }

    @Override
    public String getName() {
        return "SmsListenerModule";
    }

    private void sendEvent(String eventName, String message) {
        reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit(eventName, message);
    }

    private void registerSMSReceiver() {
        if (receiverRegistered) {
            return;
        }
        try {
            BroadcastReceiver smsReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    Bundle extras = intent.getExtras();
                    if (extras != null) {
                        Object[] pdus = (Object[]) extras.get("pdus");
                        if (pdus == null) return;
                        for (Object pdu : pdus) {
                            SmsMessage sms = SmsMessage.createFromPdu((byte[]) pdu);
                            WritableMap params = Arguments.createMap();
                            params.putString("messageBody", sms.getMessageBody());
                            params.putString("senderPhoneNumber", sms.getOriginatingAddress());
                            params.putDouble("timestamp", (double) sms.getTimestampMillis());
                            sendEvent("onSMSReceived", params.toString());
                        }
                    }
                }
            };

            IntentFilter filter = new IntentFilter("android.provider.Telephony.SMS_RECEIVED");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                this.reactContext.registerReceiver(smsReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                this.reactContext.registerReceiver(smsReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Exception e) {
            receiverRegistered = false;
        }
    }

    @ReactMethod
    public void startListeningToSMS() {
        registerSMSReceiver();
    }

    /** Reads existing inbox SMS so past PhonePe / Paytm / GPay / bank transactions can be imported. */
    @ReactMethod
    public void readInboxSms(int maxCount, Promise promise) {
        try {
            if (ContextCompat.checkSelfPermission(reactContext, android.Manifest.permission.READ_SMS)
                    != PackageManager.PERMISSION_GRANTED) {
                promise.reject("E_SMS_PERMISSION", "READ_SMS permission is not granted");
                return;
            }

            WritableArray results = Arguments.createArray();
            Uri inboxUri = Uri.parse("content://sms/inbox");
            String[] projection = new String[]{"_id", "address", "body", "date"};
            Cursor cursor = null;
            try {
                cursor = reactContext.getContentResolver().query(
                        inboxUri, projection, null, null, "date DESC"
                );
                if (cursor != null) {
                    int count = 0;
                    while (cursor.moveToNext() && count < maxCount) {
                        long id = cursor.getLong(cursor.getColumnIndexOrThrow("_id"));
                        String address = cursor.getString(cursor.getColumnIndexOrThrow("address"));
                        String body = cursor.getString(cursor.getColumnIndexOrThrow("body"));
                        long date = cursor.getLong(cursor.getColumnIndexOrThrow("date"));

                        WritableMap item = Arguments.createMap();
                        item.putDouble("id", (double) id);
                        item.putString("address", address != null ? address : "");
                        item.putString("body", body != null ? body : "");
                        item.putDouble("date", (double) date);
                        results.pushMap(item);
                        count++;
                    }
                }
            } finally {
                if (cursor != null) {
                    cursor.close();
                }
            }
            promise.resolve(results);
        } catch (Exception e) {
            promise.reject("E_READ_SMS_FAILED", e.getMessage() != null ? e.getMessage() : "Failed to read inbox SMS", e);
        }
    }

    /** Sends a real SMS from the phone's SIM via SmsManager (used for automatic split reminders). */
    @ReactMethod
    public void sendSms(String phoneNumber, String message, Promise promise) {
        try {
            if (ContextCompat.checkSelfPermission(reactContext, android.Manifest.permission.SEND_SMS)
                    != PackageManager.PERMISSION_GRANTED) {
                promise.reject("E_SEND_SMS_PERMISSION", "SEND_SMS permission is not granted");
                return;
            }
            if (phoneNumber == null || phoneNumber.trim().isEmpty()) {
                promise.reject("E_INVALID_PHONE", "Recipient phone number is required to send SMS");
                return;
            }

            SmsManager smsManager;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                smsManager = reactContext.getSystemService(SmsManager.class);
            } else {
                smsManager = SmsManager.getDefault();
            }
            if (smsManager == null) {
                smsManager = SmsManager.getDefault();
            }

            ArrayList<String> parts = smsManager.divideMessage(message);
            if (parts.size() == 1) {
                smsManager.sendTextMessage(phoneNumber, null, message, null, null);
            } else {
                smsManager.sendMultipartTextMessage(phoneNumber, null, parts, null, null);
            }

            WritableMap response = Arguments.createMap();
            response.putBoolean("sent", true);
            response.putString("to", phoneNumber);
            promise.resolve(response);
        } catch (SecurityException e) {
            promise.reject("E_SMS_SECURITY", "SMS permission denied or restricted: " + e.getMessage(), e);
        } catch (Exception e) {
            promise.reject("E_SEND_SMS_FAILED", e.getMessage() != null ? e.getMessage() : "Failed to send SMS", e);
        }
    }
}
