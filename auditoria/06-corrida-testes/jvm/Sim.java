package br.higo.ficha;
import android.content.Intent; import android.location.Location; import java.util.*;
/** Roda o RunService.java REAL (relógio trocado por SimClock) com trajetos sintéticos de verdade conhecida. */
public class Sim {
  static final double LAT0=-23.5505, LON0=-46.6333, MLAT=110751.8, MLON=102101.1; // metros por grau na latitude -23,55 (elipsoide WGS84)
  // segmento: duração s, velocidade m/s (0 = parado), rumo graus, subida total m; gap = sem GPS
  static class Seg { double dur,v,head=Double.NaN,climb,turn; boolean gap; Seg(double d,double v){dur=d;this.v=v;} Seg h(double x){head=x;return this;} Seg c(double x){climb=x;return this;} Seg t(double x){turn=x;return this;} Seg g(){gap=true;return this;} }
  static class Sc { String name,type="run"; List<Seg> segs=new ArrayList<>(); double sig=4,rho=0.983,sigW=0.7,sigZ=0,rhoZ=0.99,sigZW=1.5,tick=1000; int[] outlierAt={}; int burstAt=-1; Sc(String n){name=n;} }
  static double[] res;
  static double[] run(Sc sc,long seed){
    Random R=new Random(seed); SimClock.t=1764770000000L; long t0=SimClock.t;
    RunService.inst=null; RunService s=new RunService(); Intent in=new Intent(); in.putExtra("type",sc.type); in.putExtra("voice",true);
    s.onStartCommand(in,0,1); s.onInit(0);
    // verdade
    double x=0,y=0,z=0,head=0,tDist=0,tMoving=0,tGain=0; double nx=0,ny=0,nz=0; List<Double> tSplit=new ArrayList<>(); int nk=1;
    double total=0; for(Seg g:sc.segs) total+=g.dur; double nextFix=1000, nextTick=sc.tick, end=total*1000;
    int si=0; double segT=0; Seg g=sc.segs.get(0); head=Double.isNaN(g.head)?0:g.head; int fixN=0; double simT=0;
    while(true){
      double tn=Math.min(nextFix,nextTick); if(tn>end) break;
      // avança a verdade de simT até tn em passos de 100 ms
      while(simT<tn){ double dt=Math.min(100,tn-simT); double sec=dt/1000;
        while(segT>=g.dur*1000 && si<sc.segs.size()-1){ si++; segT=0; g=sc.segs.get(si); if(!Double.isNaN(g.head)) head=g.head; }
        if(g.turn!=0) head+=g.turn/(g.dur)*sec; // curva: graus totais ao longo do segmento
        double d=g.v*sec; x+=d*Math.sin(Math.toRadians(head)); y+=d*Math.cos(Math.toRadians(head)); tDist+=d;
        if(g.v>0){ tMoving+=sec; double dz=g.climb/(g.dur)*sec; z+=dz; if(dz>0) tGain+=dz; }
        while(tDist>=nk*1000){ tSplit.add(tMoving); nk++; }
        simT+=dt; segT+=dt; }
      SimClock.t=t0+(long)tn;
      if(tn==nextFix){ nextFix+=1000; fixN++;
        nx=sc.rho*nx+Math.sqrt(1-sc.rho*sc.rho)*R.nextGaussian()*sc.sig; ny=sc.rho*ny+Math.sqrt(1-sc.rho*sc.rho)*R.nextGaussian()*sc.sig;
        nz=sc.rhoZ*nz+Math.sqrt(1-sc.rhoZ*sc.rhoZ)*R.nextGaussian()*sc.sigZ;
        if(!g.gap){ double ex=nx+R.nextGaussian()*sc.sigW,ey=ny+R.nextGaussian()*sc.sigW;
          for(int o:sc.outlierAt) if(fixN==o){ ex+=150; }
          if(sc.burstAt>0&&fixN>=sc.burstAt&&fixN<sc.burstAt+5) ex+=80;
          Location l=new Location("gps"); l.setLatitude(LAT0+(y+ey)/MLAT); l.setLongitude(LON0+(x+ex)/MLON);
          l.setAltitude(760+z+nz+(sc.sigZ>0?R.nextGaussian()*sc.sigZW:0)); l.setVerticalAccuracyMeters((float)Math.max(3,sc.sigZ*1.5)); l.setAccuracy((float)Math.max(3,sc.sig*1.5));
          l.setSpeed((float)Math.max(0,g.v+R.nextGaussian()*0.15)); l.setTime(SimClock.t); s.onLocationChanged(l); }
      } else { nextTick+=sc.tick; s.tick.run(); }
    }
    double wall=(SimClock.t-t0)/1000.0;
    double spErr=0; int n=Math.min(tSplit.size(),s.splits.size()); for(int i=0;i<n;i++) spErr=Math.max(spErr,Math.abs(s.splits.get(i)[1]-tSplit.get(i)));
    double pace=s.dist>0? s.moving/(s.dist/1000):0, tPace=tMoving/(tDist/1000);
    return new double[]{tDist,s.dist,tMoving,s.moving,wall,s.elapsed,tGain,s.elev,pace,tPace,spErr,tSplit.size(),s.splits.size()};
  }
  static Sc sc(String n){return new Sc(n);}
  public static void main(String[] a){
    List<Sc> L=new ArrayList<>(); Sc c;
    c=sc("A reta 5 km, 3,0 m/s"); c.segs.add(new Seg(5000/3.0,3)); L.add(c);
    c=sc("A1 reta 5 km, tremida 1,5 m"); c.sigW=1.5; c.segs.add(new Seg(5000/3.0,3)); L.add(c);
    c=sc("A2 reta 5 km, pior caso: ruído branco ±4 m"); c.rho=0; c.sigW=0; c.segs.add(new Seg(5000/3.0,3)); L.add(c);
    c=sc("B pista 400 m x 12,5, 3,3 m/s"); for(int i=0;i<25;i++){ c.segs.add(new Seg(100/3.3,3.3)); c.segs.add(new Seg(100/3.3,3.3).t(180)); } L.add(c);
    c=sc("C 2 km + parado 120 s + 2 km"); c.segs.add(new Seg(2000/3.0,3)); c.segs.add(new Seg(120,0)); c.segs.add(new Seg(2000/3.0,3)); L.add(c);
    c=sc("C2 2 km + parado 120 s (tremida 1,5 m) + 2 km"); c.sigW=1.5; c.segs.add(new Seg(2000/3.0,3)); c.segs.add(new Seg(120,0)); c.segs.add(new Seg(2000/3.0,3)); L.add(c);
    c=sc("D 4 km com túnel de 60 s sem GPS"); c.segs.add(new Seg(2000/3.0-30,3)); c.segs.add(new Seg(60,3).g()); c.segs.add(new Seg(2000/3.0-30,3)); L.add(c);
    c=sc("E 3 km, 1 ponto a 150 m + 5 pontos a 80 m"); c.outlierAt=new int[]{300}; c.burstAt=600; c.segs.add(new Seg(1000,3)); L.add(c);
    c=sc("F 5 km plano, altitude ±6 m"); c.sigZ=6; c.segs.add(new Seg(5000/3.0,3)); L.add(c);
    c=sc("G morro: 1 km, 1 km +40 m, 1 km -40 m, 1 km"); c.sigZ=6; double d1=1000/3.0; c.segs.add(new Seg(d1,3)); c.segs.add(new Seg(d1,3).c(40)); c.segs.add(new Seg(d1,3).c(-40)); c.segs.add(new Seg(d1,3)); L.add(c);
    c=sc("G0 o mesmo morro, altitude sem ruído"); c.sigZ=0.0001; c.sigZW=0; c.segs.add(new Seg(d1,3)); c.segs.add(new Seg(d1,3).c(40)); c.segs.add(new Seg(d1,3).c(-40)); c.segs.add(new Seg(d1,3)); L.add(c);
    c=sc("H 1 km + parado 5 min + 1 km, altitude ±6 m"); c.sigZ=6; c.segs.add(new Seg(1000/3.0,3)); c.segs.add(new Seg(300,0)); c.segs.add(new Seg(1000/3.0,3)); L.add(c);
    c=sc("I 30 min, GPS perfeito, tick de 1007 ms"); c.sig=0.0001; c.sigW=0; c.tick=1007; c.segs.add(new Seg(1800,3)); L.add(c);
    c=sc("J caminhada 3 km, 1,4 m/s"); c.type="walk"; c.segs.add(new Seg(3000/1.4,1.4)); L.add(c);
    c=sc("K pedal 10 km, 7 m/s"); c.type="bike"; c.segs.add(new Seg(10000/7.0,7)); L.add(c);
    c=sc("B0 pista sem ruído"); c.sig=0.0001; c.sigW=0; for(int i=0;i<25;i++){ c.segs.add(new Seg(100/3.3,3.3)); c.segs.add(new Seg(100/3.3,3.3).t(180)); } L.add(c);
    c=sc("G2 morro grande: 2 km +100 m, 2 km -100 m"); c.sigZ=6; c.segs.add(new Seg(2000/3.0,3).c(100)); c.segs.add(new Seg(2000/3.0,3).c(-100)); L.add(c);
    c=sc("G3 morro grande sem ruído"); c.sigZ=0.0001; c.sigZW=0; c.segs.add(new Seg(2000/3.0,3).c(100)); c.segs.add(new Seg(2000/3.0,3).c(-100)); L.add(c);
    c=sc("G4 ondulado: 10 lombadas de 6 m em 5 km"); c.sigZ=6; for(int i=0;i<10;i++){ c.segs.add(new Seg(250/3.0,3).c(6)); c.segs.add(new Seg(250/3.0,3).c(-6)); } L.add(c);
    String only=System.getProperty("only",""); if(!only.isEmpty()) L.removeIf(q->!only.contains(q.name.split(" ")[0]+","));
    for(String[] kv:new String[][]{{"ela","EL_A"},{"elh","EL_H"}}) if(System.getProperty(kv[0])!=null) try{ RunService.class.getDeclaredField(kv[1]).setDouble(null,Double.parseDouble(System.getProperty(kv[0]))); }catch(Exception e){ throw new RuntimeException(e); }
    int N=Integer.parseInt(System.getProperty("seeds","20"));
    System.out.println("cenario | dist real m | dist app m | erro dist % | tempo mov real s | app s | ritmo real s/km | app s/km | erro ritmo s/km | elapsed-relogio s | subida real m | app m | pior erro parcial s");
    for(Sc x:L){ double[] m=new double[13]; for(int k=0;k<N;k++){ double[] r=run(x,1000+k); for(int i=0;i<13;i++) m[i]+=r[i]/N; }
      System.out.printf(Locale.ROOT,"%s | %.0f | %.0f | %+.2f | %.0f | %.0f | %.1f | %.1f | %+.1f | %+.1f | %.0f | %.1f | %.1f%n",
        x.name,m[0],m[1],(m[1]-m[0])/m[0]*100,m[2],m[3],m[9],m[8],m[8]-m[9],m[5]-m[4],m[6],m[7],m[10]); }
  }
}
