package android.app; import android.content.*;
public abstract class Service extends Context { public static final int START_NOT_STICKY=2;
 public abstract android.os.IBinder onBind(Intent i); public int onStartCommand(Intent i,int f,int id){return 0;}
 public void startForeground(int id,Notification n){} public void startForeground(int id,Notification n,int t){}
 public void stopForeground(boolean b){} public void stopSelf(){} public void onDestroy(){} }
