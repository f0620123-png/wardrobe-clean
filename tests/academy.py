"""Mobile UI, synthetic closet, deterministic local weather, no Gemini key."""
import sys,shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(25000)
    calls=[]
    page.route('**/api/gemini*',lambda r:(calls.append(1),r.abort()))
    page.route('**/v1/search?*',lambda r:r.fulfill(json={'results':[{'latitude':25,'longitude':121,'name':'台北'}]}))
    page.route('**/v1/forecast?*',lambda r:r.fulfill(json={'current':{'temperature_2m':21,'apparent_temperature':21}}))
    page.add_init_script("""if(!sessionStorage.started){
    sessionStorage.started='1';
    localStorage.wg_gemini_key="test";localStorage.wg_notes=JSON.stringify([{type:"idea",id:"i",text:"舊靈感",createdAt:Date.now()}]);
    const image=document.createElement('canvas').toDataURL();
    localStorage.setItem('wg_closet',JSON.stringify([
    ['短袖條紋','上衣','#264ba3'],['短袖印花','上衣','#ef8065'],['薄長褲','下著','#222222'],['薄外套','外套','#fafafa'],['羊毛大衣','外套','#cccccc']
    ].map(([name,category,dominant],idx)=>({name,category,id:String(idx+1),image,colors:{dominant},fit:'合身',style:'極簡',formality:'休閒',location:'台北'}))))}""")
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    page.on('pageerror',lambda err: print(err))
    def tap(name):
        page.get_by_role("button",name=name,exact=True).first.click()
    tap('學習')
    page.get_by_text("學習中心",exact=True).wait_for()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    tap("知識庫 1")
    page.get_by_text("舊靈感",exact=True).wait_for()
    tap("新增教材")
    page.get_by_label('優先推薦').fill("印花")
    page.get_by_label('減少推薦').fill("條紋")
    tap("儲存教材")
    tap("本機造型師")
    page.get_by_text("短袖印花獲得偏好加分。",exact=False).first.wait_for()
    tap("喜歡")
    tap("剛好")
    tap("學習")
    tap("回饋 1")
    page.get_by_text("21°C 剛好",exact=False).first.wait_for()
    tap('知識庫 2')
    tap('停用')
    tap("啟用")
    tap('編輯與模仿')
    assert page.get_by_label('優先推薦').input_value()=="印花"
    assert not calls
    def mock(r):
        calls.append(r.request.post_data_json)
        r.fulfill(json={"tags":["日系"],"do":["條紋"],"dont":["印花"],"pieces":["條紋短袖","薄長褲","黑色球鞋"]})
    page.route('**/api/gemini*',mock)
    page.get_by_label("公開文章網址").fill("https://example.org/fashion")
    tap("用 Gemini 解析")
    page.get_by_text("用我的衣櫥模仿").wait_for()
    assert calls[-1]["source"]=="https://example.org/fashion"
    page.get_by_label("公開文章網址").fill("")
    import base64
    image=page.evaluate("JSON.parse(localStorage.wg_closet)[0].image")
    page.locator('.academy input[type=file]').set_input_files({'name':'test.png','mimeType':'image/png','buffer':base64.b64decode(image.split(',')[1])})
    page.get_by_alt_text('參考穿搭').wait_for()
    tap("用 Gemini 解析")
    page.get_by_role("status").filter(has_text="解析完成").first.wait_for()
    assert calls[-1]["imageDataUrl"] and len(calls)==2
    tap("儲存教材")
    tap("編輯與模仿")
    assert "短袖條紋" in page.locator(".matches").inner_text()
    tap("鎖定配對並補齊穿搭")
    page.get_by_text('指定單品搭配',exact=True).first.wait_for()
    assert "短袖條紋" in page.locator('.anchor-pins').inner_text()
    assert len(calls)==2
    print("PASS lessons, legacy notes, ranking, feedback, URL and image (mock Gemini), imitation")
    b.close()
