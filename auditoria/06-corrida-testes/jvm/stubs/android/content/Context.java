package android.content; import java.io.File;
public class Context { public static final String NOTIFICATION_SERVICE="n",LOCATION_SERVICE="l",SENSOR_SERVICE="s";
 public static File dir=new File(System.getProperty("java.io.tmpdir"),"athos-run-sim");
 public Object getSystemService(String s){ if(s.equals(NOTIFICATION_SERVICE))return new android.app.NotificationManager(); if(s.equals(LOCATION_SERVICE))return new android.location.LocationManager(); return new android.hardware.SensorManager(); }
 public File getFilesDir(){ dir.mkdirs(); return dir; } public int checkSelfPermission(String p){ return 0; } }
