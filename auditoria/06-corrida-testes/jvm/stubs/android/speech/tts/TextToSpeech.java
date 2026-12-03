package android.speech.tts; public class TextToSpeech { public static final int SUCCESS=0,QUEUE_ADD=1; public static java.util.List<String> said=new java.util.ArrayList<>();
 public interface OnInitListener { void onInit(int s); }
 public TextToSpeech(android.content.Context c,OnInitListener l){}
 public int setLanguage(java.util.Locale l){return 0;} public int speak(CharSequence t,int q,android.os.Bundle b,String id){said.add(t.toString());return 0;} public void shutdown(){} }
