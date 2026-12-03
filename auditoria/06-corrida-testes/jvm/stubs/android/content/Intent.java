package android.content; import java.util.HashMap;
public class Intent { public static final int FLAG_ACTIVITY_SINGLE_TOP=1,FLAG_ACTIVITY_NEW_TASK=2; HashMap<String,Object> x=new HashMap<>();
 public Intent(){} public Intent(Context c,Class<?> k){} public Intent setFlags(int f){return this;}
 public Intent putExtra(String k,Object v){x.put(k,v);return this;} public String getStringExtra(String k){return (String)x.get(k);}
 public boolean getBooleanExtra(String k,boolean d){Object v=x.get(k);return v==null?d:(Boolean)v;} }
