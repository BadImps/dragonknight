package com.dragonknight.offline;

import android.app.Activity;
import android.app.Dialog;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.widget.*;
import java.io.IOException;
import java.io.InputStream;

/** Native update windows use the same artwork as the WebView lobby. */
final class UpdatePanel {
    private final Activity host;
    private final Dialog dialog;
    private final LinearLayout body, actions;
    private final TextView message;
    private final int gold = 0xffffd68b;
    private ProgressBar bar;
    private TextView counter;

    private int dp(int n) {
        return Math.round(n * host.getResources().getDisplayMetrics().density);
    }

    private Bitmap art(String name) {
        try (InputStream in = host.getAssets().open("3d/ui/wow/wow-" + name + ".webp")) {
            return BitmapFactory.decodeStream(in);
        } catch (IOException missing) { return null; }
    }

    UpdatePanel(Activity activity, String heading) {
        host = activity;
        dialog = new Dialog(host, android.R.style.Theme_Material_Dialog_NoActionBar);
        dialog.setOwnerActivity(host);
        Window window = dialog.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        window.setDimAmount(.72f);
        window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        Bitmap frame = art("frame-9slice"), leather = art("panel");
        ScrollView panel = new ScrollView(host) {
            final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
            final Rect src = new Rect(), dst = new Rect();
            @Override protected void onMeasure(int w, int h) {
                int width = Math.min(dp(460), MeasureSpec.getSize(w)-dp(16));
                super.onMeasure(MeasureSpec.makeMeasureSpec(Math.max(1,width),MeasureSpec.EXACTLY),h);
            }
            @Override protected void dispatchDraw(Canvas canvas) {
                super.dispatchDraw(canvas);
                if (frame == null) return;
                // Keep the four ruby corners square as the window rotates.
                int edge = Math.min(dp(46), Math.min(getWidth(),getHeight())/2);
                int[] s = {0,112,400,512};
                int[] x = {0,edge,getWidth()-edge,getWidth()};
                int[] y = {0,edge,getHeight()-edge,getHeight()};
                canvas.save();
                canvas.translate(0,getScrollY());
                for(int i=0;i<3;i++) for(int j=0;j<3;j++) {
                    if(i==1 && j==1) continue;
                    src.set(s[i],s[j],s[i+1],s[j+1]);
                    dst.set(x[i],y[j],x[i+1],y[j+1]);
                    canvas.drawBitmap(frame,src,dst,paint);
                }
                canvas.restore();
            }
        };
        if(leather!=null){
            BitmapDrawable surface = new BitmapDrawable(host.getResources(),leather);
            surface.setTileModeXY(Shader.TileMode.REPEAT,Shader.TileMode.REPEAT);
            panel.setBackground(surface);
        } else panel.setBackgroundColor(0xff20150f);
        panel.setPadding(dp(23),dp(20),dp(23),dp(20));
        body = new LinearLayout(host);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER_HORIZONTAL);
        panel.addView(body,new ScrollView.LayoutParams(-1,-2));
        TextView banner = text("◆   DRAGONKNIGHT   ◆",11,0xffd2a564);
        banner.setLetterSpacing(.14f);
        banner.setTypeface(Typeface.SERIF,Typeface.BOLD);
        TextView title = text(heading,21,gold);
        title.setTypeface(Typeface.SERIF,Typeface.BOLD);
        if(android.os.Build.VERSION.SDK_INT>=28)title.setAccessibilityHeading(true);
        title.setPadding(0,dp(4),0,dp(9));
        View line = new View(host);
        line.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
            new int[]{0x00dba857,0xffdba857,0x00dba857}));
        body.addView(line,-1,dp(1));
        message = text("",15,0xfff4e6ca);
        message.setPadding(0,dp(10),0,dp(12));
        actions = new LinearLayout(host);
        dialog.setContentView(panel);
        window.setLayout(-2,-2);
    }

    private TextView text(String value,int size,int color){
        TextView view = new TextView(host);
        view.setText(value);
        view.setGravity(Gravity.CENTER);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setShadowLayer(3,0,2,Color.BLACK);
        body.addView(view,-1,-2);
        return view;
    }

    UpdatePanel setMessage(String value){ message.setText(value); return this; }

    UpdatePanel setView(EditText field){
        field.setTextColor(0xffffeed5);
        field.setHintTextColor(0xffcfb794);
        body.addView(field,-1,-2);
        return this;
    }

    private UpdatePanel action(String label,int id,DialogInterface.OnClickListener click){
        boolean primary=id==DialogInterface.BUTTON_POSITIVE;
        Button b=new Button(host);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTextColor(gold);
        b.setTypeface(Typeface.SERIF,Typeface.BOLD);
        b.setShadowLayer(2,0,2,Color.BLACK);
        b.setPadding(dp(5),dp(6),dp(5),dp(6));
        b.setMinHeight(dp(48));
        GradientDrawable face=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            primary?new int[]{0xffa33923,0xff711611,0xff430b08}:new int[]{0xff493527,0xff20160f});
        face.setStroke(dp(1),primary?0xffe4b456:0xff986834);
        face.setCornerRadius(dp(4));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x66ffe299),face,null));
        b.setOnClickListener(v->{dialog.dismiss();if(click!=null)click.onClick(dialog,id);});
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
        lp.setMargins(dp(3),dp(3),dp(3),dp(3));
        if(id==DialogInterface.BUTTON_NEUTRAL)body.addView(b,-1,-2);
        else actions.addView(b,primary?actions.getChildCount():0,lp);
        return this;
    }

    UpdatePanel setPositiveButton(String label,DialogInterface.OnClickListener click){
        return action(label,DialogInterface.BUTTON_POSITIVE,click);
    }
    UpdatePanel setNegativeButton(String label,DialogInterface.OnClickListener click){
        return action(label,DialogInterface.BUTTON_NEGATIVE,click);
    }
    UpdatePanel setNeutralButton(String label,DialogInterface.OnClickListener click){
        return action(label,DialogInterface.BUTTON_NEUTRAL,click);
    }

    void show(){
        if(host.isFinishing()||host.isDestroyed())return;
        if(actions.getChildCount()>0)body.addView(actions,-1,-2);
        dialog.show();
    }

    void startDownload(){
        dialog.setCancelable(false);
        bar=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        bar.setProgressTintList(ColorStateList.valueOf(gold));
        bar.setIndeterminateTintList(ColorStateList.valueOf(gold));
        bar.setProgressBackgroundTintList(ColorStateList.valueOf(0xff503928));
        bar.setIndeterminate(true);
        body.addView(bar,-1,dp(16));
        counter=text("Connecting…",15,gold);
        show();
    }

    void progress(int percent){
        bar.setIndeterminate(false);
        bar.setProgress(percent);
        counter.setText(percent+"%");
    }

    void verifying(){
        bar.setIndeterminate(true);
        counter.setText("Verifying update…");
    }

    void dismiss(){dialog.dismiss();}
}
