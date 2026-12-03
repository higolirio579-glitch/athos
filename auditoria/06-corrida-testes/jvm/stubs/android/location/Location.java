package android.location;
/** Stub de teste. distanceTo = algoritmo do AOSP (Location.computeDistanceAndBearing, Vincenty no WGS84). */
public class Location { double lat,lon,alt; float acc,spd,vacc; long time; boolean hAlt,hAcc,hSpd,hVacc;
 public Location(String p){}
 public void setLatitude(double v){lat=v;} public void setLongitude(double v){lon=v;} public void setAltitude(double v){alt=v;hAlt=true;}
 public void setAccuracy(float v){acc=v;hAcc=true;} public void setSpeed(float v){spd=v;hSpd=true;} public void setTime(long t){time=t;}
 public void setVerticalAccuracyMeters(float v){vacc=v;hVacc=true;}
 public double getLatitude(){return lat;} public double getLongitude(){return lon;} public double getAltitude(){return alt;}
 public float getAccuracy(){return acc;} public float getSpeed(){return spd;} public long getTime(){return time;}
 public boolean hasAltitude(){return hAlt;} public boolean hasAccuracy(){return hAcc;} public boolean hasSpeed(){return hSpd;}
 public boolean hasVerticalAccuracy(){return hVacc;} public float getVerticalAccuracyMeters(){return vacc;}
 public float distanceTo(Location d){ return (float)dist(lat,lon,d.lat,d.lon); }
 public static double dist(double lat1,double lon1,double lat2,double lon2){
  int MAXITERS=20; lat1*=Math.PI/180.0; lat2*=Math.PI/180.0; lon1*=Math.PI/180.0; lon2*=Math.PI/180.0;
  double a=6378137.0,b=6356752.3142,f=(a-b)/a,aSqMinusBSqOverBSq=(a*a-b*b)/(b*b),L=lon2-lon1,A=0.0;
  double U1=Math.atan((1.0-f)*Math.tan(lat1)),U2=Math.atan((1.0-f)*Math.tan(lat2));
  double cosU1=Math.cos(U1),cosU2=Math.cos(U2),sinU1=Math.sin(U1),sinU2=Math.sin(U2),cosU1cosU2=cosU1*cosU2,sinU1sinU2=sinU1*sinU2;
  double sigma=0,deltaSigma=0,cosSqAlpha,cos2SM,cosSigma,sinSigma,cosLambda,sinLambda,lambda=L;
  for(int iter=0;iter<MAXITERS;iter++){ double lambdaOrig=lambda; cosLambda=Math.cos(lambda); sinLambda=Math.sin(lambda);
   double t1=cosU2*sinLambda,t2=cosU1*sinU2-sinU1*cosU2*cosLambda,sinSqSigma=t1*t1+t2*t2; sinSigma=Math.sqrt(sinSqSigma);
   cosSigma=sinU1sinU2+cosU1cosU2*cosLambda; sigma=Math.atan2(sinSigma,cosSigma);
   double sinAlpha=(sinSigma==0)?0.0:cosU1cosU2*sinLambda/sinSigma; cosSqAlpha=1.0-sinAlpha*sinAlpha;
   cos2SM=(cosSqAlpha==0)?0.0:cosSigma-2.0*sinU1sinU2/cosSqAlpha; double uSquared=cosSqAlpha*aSqMinusBSqOverBSq;
   A=1+(uSquared/16384.0)*(4096.0+uSquared*(-768+uSquared*(320.0-175.0*uSquared)));
   double B=(uSquared/1024.0)*(256.0+uSquared*(-128.0+uSquared*(74.0-47.0*uSquared))),C=(f/16.0)*cosSqAlpha*(4.0+f*(4.0-3.0*cosSqAlpha)),cos2SMSq=cos2SM*cos2SM;
   deltaSigma=B*sinSigma*(cos2SM+(B/4.0)*(cosSigma*(-1.0+2.0*cos2SMSq)-(B/6.0)*cos2SM*(-3.0+4.0*sinSigma*sinSigma)*(-3.0+4.0*cos2SMSq)));
   lambda=L+(1.0-C)*f*sinAlpha*(sigma+C*sinSigma*(cos2SM+C*cosSigma*(-1.0+2.0*cos2SM*cos2SM)));
   if(Math.abs((lambda-lambdaOrig)/lambda)<1.0e-12)break; }
  return b*A*(sigma-deltaSigma); } }
