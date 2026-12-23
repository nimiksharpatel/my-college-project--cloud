# Deal Hunter India v1.2 — Product Scanner Test Extension

Ye test version hai. Ye khud poori internet nahi ghumta. Tum jo Indian shopping category/search page Chrome me khologe, ye use scroll karega, phir khud Next page par jakar tumhare chune hue pages (default 10) scan karke 70% ya usse zyada discount wale product links ikattha karega.

Supported sites in v1.2:
Amazon.in, Flipkart, Myntra, Ajio, Meesho, Snapdeal, Tata CLiQ, Nykaa, JioMart, Croma, Reliance Digital, Vijay Sales.

## Chrome me install kaise karein

1. ZIP file ko pehle extract/unzip karo.
2. Chrome me `chrome://extensions` kholo.
3. Upar right side **Developer mode** ON karo.
4. **Load unpacked** dabao.
5. Extract kiya hua `deal-hunter-extension-v1.2` folder select karo. Agar purana v0.1 installed hai to use pehle Remove kar do, taaki confusion na ho.
6. Extension ko toolbar me pin kar lo.

## Use kaise karein

1. Kisi site ki sale/category/search ka **Page 1** kholo. Example: Flipkart par shoes search karke discount filter lagao.
2. Extension icon dabao.
3. Minimum discount `70`, Auto-scroll steps `4`, aur **Kitne pages scan karne hain?** me `10` rakho.
4. **Scan All Pages** dabao. Extension har page scroll karke khud Next page par jayega. Popup band ho jaye to bhi scan background me chalega, lekin shopping wala tab band mat karna.
5. 10 pages me lagbhag 1–2 minute lag sakte hain. Beech me rokna ho to extension kholkar **Stop Scan** dabao.
6. Deals list me aayengi. Duplicate links dobara add nahi honge.
6. **Copy All** se text copy hoga.
7. **WhatsApp Share** se WhatsApp khulega; chat/channel tumhe select karke Send dabana hoga.

## Telegram auto-send setup

1. Telegram me `@BotFather` kholo.
2. `/newbot` bhejkar apna bot banao aur token copy karo.
3. Bot ko apne Telegram channel/group me admin banao.
4. Extension me token aur channel ID daalo. Public channel ke liye `@channelname`, private channel/group ke liye numeric ID lag sakti hai.
5. **Save**, phir **Send to Telegram** dabao.

Token password jaisa hai. Kisi ko mat bhejna, screenshot me bhi nahi.

## WhatsApp auto-send ki sachchai

Personal WhatsApp number se fully automatic bulk message bhejna WhatsApp ka official feature nahi hai. Unofficial tools se number ban ho sakta hai.

Safe options:
- WhatsApp Share button: message ready milega, chat/channel select karke tum Send daboge.
- WhatsApp Business Platform API: official hai, lekin setup, business verification, approved template aur per-message cost lag sakta hai. Ye channel par post karne ke liye nahi, mainly customers ko message bhejne ke liye hai.

## Important limits

- Chrome aur page khula hona chahiye.
- Bahut tez ya baar-baar auto-scroll karne se site captcha dikha sakti hai ya account par restriction laga sakti hai. Isliye extension slow scroll karta hai aur pages ke beech rukta hai.
- Har site ka design alag hota hai aur badalta rehta hai, isliye koi site galat ya kam deals de sakti hai.
- 70% OFF hamesha asli bachat nahi hoti; kuch sellers MRP badha dete hain. Post karne se pehle price check karo.
- Agar affiliate link use karoge to post me affiliate disclosure dena chahiye.

## Agla version ban sakta hai

- Tumhari di hui category links ki list ek-ek karke kholna
- Roz fixed time par scan
- Price history / fake discount check
- Affiliate link auto-add
- Sirf nayi deals bhejna
- Telegram par photo ke saath post

## v1.2 me kya theek hua

- Category/filter links (jaise `/footwear/pr?sid=...`) ab product nahi mane jayenge; sirf asli product links (Flipkart `/p/itm...`, Amazon `/dp/...` aadi) liye jayenge.
- Har deal me company/brand aur product name alag milega.
- Price aur MRP product card ke andar se liye jayenge; kata hua (strikethrough) daam MRP mana jayega.
- Discount alag line me dikhega, aur price/MRP se dobara calculate karke check hoga — galat % wali deal bahar ho jayegi.

## v1.2 diagnostic

Scan ke baad status me dikhega: kitne product links mile aur sabse zyada discount kitna tha.
- Product links mile lekin sabse zyada discount 70% se kam hai = us page par sach me 70%+ deal nahi hai. Site ka Discount filter lagao ya test ke liye threshold 50 karke dekho.
- Product links 0 mile = parser us page ko nahi padh paya. Page refresh (F5) karke dobara try karo, phir bhi 0 aaye to screenshot bhejo.
- Naya version install karne ke baad shopping page ko ek baar refresh (F5) zaroor karo.

## v1.2 fallback + debug

Agar strict product-link rule se 0 product milein, to extension purane generic tareeke par wapas jayega, lekin ab har deal ko card ke andar photo + brand + product name + price + MRP + sahi discount calculation se prove karna hoga. Category/filter links phir bhi bahar rahenge.
Scan ke baad **Copy Debug Report** dabakar report chat me paste kar sakte ho; usme page ke link patterns dikhte hain, jisse exact galti pakdi ja sakti hai.

## v1.2 One-Click

Ab kuch dhundhna ya filter lagana nahi hai. Extension kholo aur sirf **🔥 70%+ Deals Lao** button dabao.
Extension khud Flipkart ke 70%+ discount filter wale pages kholega (Men's Footwear, Women's Footwear, Shoes Search, Men's T-Shirts), har category ke 2 pages scroll + pagination scan karega, aur deals list me dega. 30 deals milte hi ruk jayega. Khula hua tab band mat karna; popup band ho jaye to bhi scan chalta rahega.
Phir **Copy All**, **WhatsApp Share** ya Telegram setup ke baad **Send to Telegram** dabao.

## v1.2 Aur categories/sites

Ek button ab 15 preset categories scan karega — Flipkart (men's/women's footwear, men's t-shirts, kurtis, jeans, sarees, backpacks, sunglasses), Myntra (men t-shirts, women dresses, men casual shoes, men jeans) aur Amazon (shoes, t-shirts, watches) — sab 70%+ discount filter ke saath. Har category ka 1 page, 50 deals milte hi ruk jayega. Koi ek site/page fail ho jaye to baaki chalte rahenge.

## v1.2 Roz auto deals

Daily auto scan by default ON hai, roz subah 10:00 baje. Extension khud tab kholkar 15 categories se 70%+ deals laayega aur notification dega ki kitni deals mili. Time badalna ho to popup me "Roz auto deals" section me time set karke "Daily time save karo" dabao. Us time Chrome khula hona chahiye; Chrome band tha to agli baar Chrome khulte hi us din ki deals aa jayengi.

## v1.3 Daily time 10:00

Roz auto deals ka time subah 10:00 baje set hai.

## v1.4 Background scan

Ab scan background me hota hai — koi website samne nahi khulti. Extension ek chhupa hua background tab use karta hai (tab bar me peeche dikh sakta hai, use click/band mat karo), scan khatm hote hi wo tab khud band ho jata hai. Roz 10:00 baje wala auto bhi isi background tareeke se chalega.

## v1.5 Excel download

Deals aane ke baad "📊 Excel Download" button dabao — saari deals ek Excel file (.xlsx) me download hongi. Columns: Product Name, Company, Discount, Price, MRP, Link. File ka naam date-time ke saath hoga, jaise deals-2026-12-17-1806.xlsx.

## v1.6 Notification fix

Agar 10 baje ka auto run miss ho jaye (Chrome band tha ya notification block hua), to ab extension popup kholte hi aaj ki deals background me laana shuru kar dega. Deals ki ginti extension icon par badge me dikhegi. Popup me "Test notification bhejo" button se check kar sakte ho ki notification aa raha hai ya nahi, aur aakhri auto run ka time bhi wahi dikhega.

## v1.7 Telegram auto-send

Popup ke "Telegram auto-send setup" me bot token aur channel ID (@yourchannel) save kar do. Uske baad roz 10:00 baje wali deals Telegram channel par apne aap chali jayengi, notification me bhi likha aayega kitni deals bheji. Token kisi ko mat bhejna, chat me bhi nahi.

## v1.8 GrowDealz style (2026-12-21)
- Ek deal = ek photo post, chhota format: "🔥 73% Off: PUMA Shoes at ₹1,214 / MRP: ₹4,499 / link"
- Roz 10 baje scan, top 20 deals queue me, har ghante 2 post (Chrome khula hona chahiye)
- Cuelinks API key popup me daalne par links apne aap affiliate (approval ke baad); key khaali ho to normal link
- Photo na mile to text post chala jayega

## v1.9 flood fix (2026-12-21)
- Manual "Send to Telegram" bhi hourly queue me jata hai: 2 post abhi, baaki har ghante 2 (v1.8 me manual send ek saath 20 post flood kar deta tha)
- Post ho chuki deal dobara nahi jayegi (duplicate skip), din me total 20 post se zyada nahi
- Button dobara dabane par extra flood nahi hoga

## v2.0 Duplicate band (2026-12-21)
- Post ho chuki deal 30 din tak dobara nahi jayegi (link + naam/price dono se pehchan)
- Roz scan gehra (2 page/category, 80 tak) taaki duplicate hatne ke baad bhi 20 nayi deals milein
- Notification me duplicate skip count dikhega

## v2.1 Purani deals ki history (2026-12-21)
- v1.7 tak Telegram par gayi deals ki history save nahi hoti thi; v2.1 update hote hi last scan ki deals ko ek baar history me daal deta hai, taaki kal ka scan unhe dobara na bheje
- Install v2.0 jaisa hi: files purane folder me overwrite karke Reload — naya folder load karne se purani list nahi milegi

## v2.2 Hafte me ek item ek baar (2026-12-22)
- Price/colour/size/slug/tracking badalne par bhi wahi item duplicate mana jayega
- Product ID (Flipkart itm/pid, Amazon ASIN, Myntra id) + naam se pehchan
- Queue me daalte hi 7 din ka lock; queue ke andar ke duplicate post se pehle saaf
- Update par aaj ke scan ki deals history me, taaki kal repeat na hon
