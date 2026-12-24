# Deal Hunter Cloud — Chrome band, deals automatic

Server par chalta hai: roz 10 baje IST scan, har ghante 2 photo post,
hafte me ek item sirf ek baar. Computer/Chrome khula rakhne ki zaroorat nahi.

## Free setup (GitHub Actions)
1. github.com par free account banao
2. Naya repository banao (Public rakho — free minutes unlimited milte hain; token secret me safe rehta hai, files me nahi hota), is folder ki saari files upload karo
3. Repo me Settings -> Secrets and variables -> Actions -> New repository secret:
   - BOT_TOKEN = BotFather wala token
   - CHAT_ID = @tumhara_channel
   - CUELINKS_KEY = (approval ke baad, optional)
4. Actions tab me "Deal Hunter Cloud" -> Run workflow dabakar test karo.
   PEHLA run jaanbujh kar 0 post karega — wo sirf aaj ki deals history me lock
   karta hai taaki extension se ja chuki deals repeat na hon. Actions log me
   "Seed done" dikhe to samjho sahi hai. Asli deals seed ke agle din 10 baje
   ke baad se jayengi — kal se chahiye to seed aaj hi karna hoga; seed kal
   hua to asli deals parso se jayengi aur kal extension hi chalana. Cloud ki
   pehli asli subah se pehle extension ka daily auto OFF kar do (dono saath
   chalenge to duplicate aa sakta hai).

Token kabhi chat me mat bhejna, sirf GitHub secret me daalna.

## Dhyaan do
- Free server ka IP videshi hota hai; kuch sites kabhi captcha/block kar sakti hain.
  Agar deals kam aayein to India VPS (lagbhag ₹300-500/mahina) par yahi code chalega.
- History state.json me save hoti hai, isliye duplicate nahi aayega.
