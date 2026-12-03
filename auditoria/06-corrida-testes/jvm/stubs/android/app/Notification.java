package android.app; public class Notification { public static final int FOREGROUND_SERVICE_IMMEDIATE=1;
 public static class Builder { public Builder(android.content.Context c){} public Builder(android.content.Context c,String ch){}
  public Builder setSmallIcon(int i){return this;} public Builder setContentTitle(CharSequence s){return this;} public Builder setContentText(CharSequence s){return this;}
  public Builder setOngoing(boolean b){return this;} public Builder setOnlyAlertOnce(boolean b){return this;} public Builder setShowWhen(boolean b){return this;}
  public Builder setContentIntent(PendingIntent p){return this;} public Builder setForegroundServiceBehavior(int b){return this;} public Notification build(){return new Notification();} } }
