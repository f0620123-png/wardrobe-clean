"""Mobile weather controls, simulated GPS and deterministic forecasts."""
import sys, shutil
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(8000)
    page.add_init_script("""navigator.geolocation.getCurrentPosition=(ok,no)=>{
      window.locate=()=>ok({coords:{latitude:23,longitude:120}});
      if(window.denied) no();
    }""")
    points=[]
    def weather(r):
        q=parse_qs(urlsplit(r.request.url).query)
        point=tuple(float(q[k][0]) for k in ['latitude','longitude'])
        points.append(point)
        r.fulfill(json={"current":{"weather_code":3,"temperature_2m":12.3,"apparent_temperature":9.4 if point[0]>25 else 6.7,"time":"2027-01-01T16:15"}})
    page.route('**/v1/forecast?*', weather)
    page.route('**/v1/search?*',lambda r:r.fulfill(json={}))
    page.goto(sys.argv[1])
    def tap(s): page.get_by_role("button",name=s,exact=True).first.click()
    def see(s): page.get_by_text(s,exact=False).first.wait_for()
    tap('設定')
    tap('台北')
    see('台北市 · 氣溫 12°C · 體感 9°C')
    page.evaluate('window.locate()')
    tap('新竹')
    see('新竹市 · 氣溫 12°C · 體感 7°C')
    tap('重新抓天氣')
    see('新竹市 · 氣溫 12°C · 體感 7°C')
    assert points==[(25.033,121.5654),(24.8066,120.9686),(24.8066,120.9686)],points
    search=page.get_by_placeholder('輸入城市',exact=False)
    search.fill('新竹縣')
    tap('查詢')
    see('新竹縣竹北市 · 氣溫')
    search.fill('未知地點')
    tap('查詢')
    see('查無此城市')
    assert '體感 7°C' not in page.locator('body').inner_text()
    page.evaluate('window.denied=true')
    tap('全部')
    see('未取得定位，預設台北市')
    assert points[-1]==(25.033,121.5654)
    page.route('**/v1/forecast?*',lambda r:r.fulfill(status=503,json={}))
    tap('新竹')
    see('天氣資料暫時無法使用')
    assert '體感 9°C' not in page.locator('body').inner_text()
    print('PASS mobile city selection, late GPS, refresh, county, missing location, failure')
    browser.close()
