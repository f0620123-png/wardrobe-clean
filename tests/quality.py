"""Disposable local data. Pass a static build URL as argv[1]."""
import shutil,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'))
    page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.set_default_timeout(35000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route("**/v1/**",lambda r:r.abort())
    page.route("**/api/wardrobe**",lambda r:r.abort())
    page.route("**/api/gemini*",lambda r:(errors.append("unexpected Gemini request"),r.abort()))
    page.add_init_script("""if(!localStorage.seed){
     localStorage.seed=1;
     const c=document.createElement('canvas');c.width=c.height=540;
     const ctx=c.getContext('2d');
     ctx.clip(new Path2D('M0 252 L72 72 Q94 26 210 0 Q270 55 330 0 Q446 26 468 72 L540 252 L450 293 L450 540 L90 540 L90 293 Z'));
     ctx.fillStyle='#111b2a';ctx.fillRect(0,0,540,540);ctx.fillStyle='#fcfcff';
     for(let y=80;y<540;y+=52)ctx.fillRect(0,y,540,5);
     localStorage.wg_closet=JSON.stringify(Array.from({length:9},(_,n)=>({name:n===8?'IMG_1234':n<4?'短袖上衣'+n:'薄長褲'+n,category:n===8?'待分類':n<4?'上衣':'下著',id:'i'+n,colors:{dominant:n<4?'#122a44':'#a9a9a9'},image:n===8?c.toDataURL():''})));
     localStorage.wg_timeline=JSON.stringify([1,35].map(n=>({id:'w'+n,createdAt:Date.now()-n*86400000,woreAt:Date.now()-n*86400000,styleName:n===1?'簡約':'休閒',outfit:{topId:'i1',bottomId:'i4'}})));
    }""")
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    def tap(name):page.get_by_role('button',name=name,exact=True).first.click()
    page.locator('.q-scan summary').click()
    page.locator('.q-scan').get_by_text('套用',exact=True).first.click()
    page.locator('.q-scan').wait_for(state='detached')
    tap("今日")
    card=page.locator('.daily-card').first
    card.locator('.quality summary').click()
    assert card.locator('.q-points b').count()==4
    assert page.locator('.daily-card').count()==3
    def chosen():return card.locator('.daily-layout').inner_text()
    previous=chosen()
    tap("換一套")
    assert chosen()!=previous
    tap('喜歡')
    page.get_by_label("穿著時的氣溫").first.fill('21')
    tap('太熱')
    assert page.evaluate("JSON.parse(localStorage.wg_notes)[0].like===1&&JSON.parse(localStorage.wg_notes)[0].feel==='太熱'")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    tap("統計")
    page.get_by_text('最常穿的風格從',exact=False).first.wait_for()
    assert not errors,errors
    print('PASS photo, rating, rotation, feedback, evolution and mobile width')
    b.close()
