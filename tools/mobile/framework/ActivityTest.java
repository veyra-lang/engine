package veyra.player;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadows.ShadowWebView;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, qualifiers="w390dp-h844dp-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class ActivityTest {
    static String option(String key) { return System.getProperty("veyra." + key); }
    static void collect(View v,ArrayList<View> list) {
        if (v.getVisibility() != View.VISIBLE) return;
        list.add(v);
        if(v instanceof ViewGroup) {
            var group = (ViewGroup)v;
            for (int i = 0; i < group.getChildCount(); i++) collect(group.getChildAt(i),list);
        }
    }
    static ArrayList<View> views(View v) {
        var result = new ArrayList<View>();
        collect(v,result);
        return result;
    }
    static Button button(View v,String text) {
        for (View item : views(v))
            if (item instanceof Button && text.equals(((Button)item).getText().toString())) return (Button)item;
        throw new AssertionError("Missing control "+text);
    }
    static void frame(View root, int width, int height, String name) throws Exception {
        for (int i=0;i<3;i++) {
            root.requestLayout();
            root.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));
            root.layout(0,0,width,height);
        }
        var controls = new ArrayList<Rect>();
        boolean title = false;
        for (View view : views(root)) {
            if (view instanceof TextView label && label.getText().toString().equals(option("title"))) {
                var lines = label.getLayout();
                assertNotNull(lines);
                for(int i=0;i<lines.getLineCount();i++)
                    assertEquals("Ellipsis in "+option("title")+" at "+name,0,lines.getEllipsisCount(i));
                title = true;
            }
            if (!(view instanceof Button)) continue;
            Rect where = new Rect(0,0,view.getWidth(),view.getHeight());
            for(View current=view;current!=root;current=(View)current.getParent())
                where.offset(current.getLeft(),current.getTop());
            String label = name + " " + ((Button)view).getText() + " " + where;
            assertTrue(label,where.width()>=44 && where.height()>=44);
            assertTrue(label,where.left>=0 && where.top>=0 && where.right<=width && where.bottom<=height);
            assertFalse(label,where.contains(width/2,height/2));
            for(Rect other:controls)assertFalse(label+" overlaps "+other,Rect.intersects(where,other));
            controls.add(where);
        }
        assertTrue("Missing game title",title);
        assertTrue(controls.size()>=3);
        Bitmap canvas = Bitmap.createBitmap(width,height, Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(canvas));
        try (FileOutputStream out = new FileOutputStream(name + ".png")) {
            assertTrue(canvas.compress(Bitmap.CompressFormat.PNG,100,out));
        }
        canvas.recycle();
    }
    @Test public void launch() throws Exception {
        boolean nativeGame = Boolean.parseBoolean(option("native"));
        Intent launch = new Intent(RuntimeEnvironment.getApplication(),GameActivity.class);
        launch.putExtra("veyra.verify",nativeGame);
        JSONObject report = new JSONObject();
        report.put("api",android.os.Build.VERSION.SDK_INT);
        try (var controller=Robolectric.buildActivity(GameActivity.class,launch).setup()) {
            Activity activity=controller.get();
            assertEquals(option("package"),activity.getPackageName());
            assertTrue((activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE)!=0);
            View root=activity.findViewById(android.R.id.content);
            assertNotNull(root);
            if(nativeGame) {
                File verification = new File(activity.getFilesDir(),"verify.json");
                assertTrue("Missing native result",verification.isFile());
                JSONObject result=new JSONObject(Files.readString(verification.toPath()));
                assertTrue(result.getBoolean("match"));
                assertEquals(1,result.getInt("result"));
                report.put("game",result);
                frame(root,390,844,"portrait");
                int controls=0;
                for(View item:views(root))if(item instanceof Button)controls++;
                report.put("controls",controls);
                assertTrue(controls>=3);
                button(root,"Again").performClick();
                button(root,"Pause").performClick();
                frame(root,844,390,"landscape");
                frame(root,320,520,"compact");
                button(root,"Play").performClick();
                button(root,"Replay").performClick();
                button(root,"Back").performClick();
                assertNotNull(button(root,"Play"));
                report.put("replayControl",true);
                report.put("layouts",3);
            } else {
                WebView web=null;
                for(View item:views(root))if(item instanceof WebView)web=(WebView)item;
                assertNotNull("WebView failed to start",web);
                ShadowWebView shadow = org.robolectric.shadow.api.Shadow.extract(web);
                var request=shadow.getLastLoadDataWithBaseURL();
                assertNotNull(request);
                assertEquals("text/html",request.mimeType);
                assertEquals("https://appassets.androidplatform.net/assets/game.html",request.baseUrl);
                try(InputStream f=activity.getAssets().open("game.html")){
                    byte[] data=f.readAllBytes();
                    assertEquals(new String(data,StandardCharsets.UTF_8),request.data);
                    report.put("htmlBytes",data.length);
                }
                assertFalse(web.getSettings().getAllowFileAccess());
                assertFalse(web.getSettings().getAllowContentAccess());
                assertTrue(web.getSettings().getJavaScriptEnabled());
                assertTrue(web.getSettings().getBlockNetworkLoads());
            }
            controller.pause().stop();
        }
        Files.writeString(new File("startup.json").toPath(),report.toString()+"\n");
    }
}
