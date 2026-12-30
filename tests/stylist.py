"""Mobile UI, synthetic closet, deterministic local weather, no Gemini key."""
import sys,shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(10000)
    calls=[]
    page.route('**/api/gemini*',lambda r:(calls.append(1),r.abort()))
    page.route('**/v1/search?*',lambda r:r.fulfill(json={'results':[{'latitude':25,'longitude':121,'name':'台北'}]}))
    page.route('**/v1/forecast?*',lambda r:r.fulfill(json={'current':{'temperature_2m':30,'apparent_temperature':30}}))
    page.add_init_script("""if(!sessionStorage.started){
    sessionStorage.started='1';
    const image=document.createElement('canvas').toDataURL();
    localStorage.setItem('wg_closet',JSON.stringify([
    ['短袖條紋','上衣','#264ba3'],['短袖印花','上衣','#ef8065'],['薄長褲','下著','#222222'],['薄外套','外套','#fafafa'],['羊毛大衣','外套','#cccccc']
    ].map(([name,category,dominant],idx)=>({name,category,id:String(idx+1),image,colors:{dominant},fit:'合身',style:'極簡',formality:'休閒',location:'台北'}))))}""")
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    def go():
        page.get_by_role('button',name='造型師',exact=True).first.tap()
        page.get_by_text('搭配參考分',exact=False).first.wait_for()
        page.get_by_text('個人色彩 ·',exact=False).first.tap()
    go()
    page.get_by_label('哪一組更襯膚色').select_option("冷")
    page.get_by_label('哪種色調').select_option("明亮")
    page.get_by_text("個人色彩 · 冬冷").wait_for()
    assert '短袖條紋' in page.locator('.weather-look').inner_text()
    page.get_by_text("換一套",exact=False).first.tap()
    assert '短袖印花' in page.locator('.weather-look').inner_text()
    assert '羊毛大衣' not in page.locator('.weather-look').inner_text()
    page.get_by_text("身形與尺寸",exact=False).first.tap()
    page.get_by_label('身體胸圍').fill('96')
    page.get_by_label('商品平量胸寬').fill('53')
    page.get_by_text("建議平量胸寬約 52–54",exact=False).wait_for()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload(wait_until='domcontentloaded')
    go()
    assert page.get_by_label('哪一組更襯膚色').input_value()=='冷'
    assert not calls
    print('PASS mobile styling, palette, rotation, size and local persistence')
    b.close()
