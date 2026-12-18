# HR Inventory — ระบบคลังพัสดุและครุภัณฑ์สำนักงาน

ระบบจัดการคลังพัสดุแบบ **ไม่ต้องเขียนโค้ด** แบ่งเป็น 2 ส่วน:

| ส่วน | หน้าที่ | โฮสต์ |
|---|---|---|
| **หน้าเว็บ (static)** | แสดงผลและรับ input ทั้งหมด | GitHub Pages |
| **Google Apps Script** | **รับ–ส่งข้อมูลอย่างเดียว (JSON API)** ไม่มีหน้าเว็บ | script.google.com |

## ลิงก์ใช้งาน
- **แดชบอร์ดจัดการคลัง (ผู้ดูแล):** https://dinoeater-th.github.io/HR-Inventory-/index.html
- **หน้าเบิกของ (เจ้าหน้าที่ · เบิกออกเท่านั้น):** https://dinoeater-th.github.io/HR-Inventory-/withdraw.html
- **URL ของ API (Apps Script):** ดูได้จาก `config.js`

## ความสามารถ
- แดชบอร์ด: จำนวนรายการ/คงเหลือรวม/มูลค่า/ครุภัณฑ์/รายการใกล้หมด + สรุปตามหมวดหมู่
- เพิ่ม แก้ไข ลบ พัสดุและครุภัณฑ์ (มีปุ่มลบพร้อมยืนยัน)
- รับเข้า / เบิกออก **หลายรายการต่อครั้งได้** (เพิ่มลงตะกร้า → บันทึกทั้งหมด พร้อมใบสรุปผล), ปรับยอดคงเหลือแบบรายการเดียว
- เลือกหน่วยงานได้: งานกลยุทธ์ฯ · งานบริการฯ · งานพัฒนาฯ · งานสวัสดิการฯ
- หมวดหมู่พัสดุมาตรฐาน 11 หมวด: กระดาษ · อุปกรณ์เขียนและลบ · แฟ้มและซอง · อุปกรณ์หนีบและเย็บ · กาวและเทป ·
  อุปกรณ์ตัดและวัด · ตรายางและหมึก · ไอทีและอิเล็กทรอนิกส์ · สมุดและเบ็ดเตล็ด · อุปกรณ์จัดเก็บเอกสาร · อื่นๆ
- รหัสพัสดุอัตโนมัติ 4 หลัก (`0001`–`9999`)
- นำเข้ารายการจาก **ไฟล์ CSV** หรือ **ลิงก์** (Google Sheet / CSV)
- หน้าเบิกของแยกเฉพาะ: **เลือกได้หลายรายการต่อครั้ง**, บันทึกแล้วขึ้น **หน้าต่างใบเบิก**,
  ปุ่มเบิก **ห้ามกดซ้ำ**, สต็อก **ตัดแบบ realtime**, ไม่มีช่องรับเข้า และไม่เห็นข้อมูลฝั่งจัดการคลัง
- แจ้งเติมเงิน Printer จากหน้า **`printer.html`** (ลิงก์ **🖨️ แจ้งเติมเงิน Printer** บนหัวเว็บแดชบอร์ด) แบบฟอร์มบังคับอีเมล + เลือกจำนวน 500/1,000/1,500/2,000 และส่งข้อความแจ้งเตือนไป Google Chat (การ์ด Cards v2 พร้อมลิงก์อีเมล) พร้อมประวัติแยกในแท็บ `PrinterTopups`

## โครงสร้างไฟล์
```
Code.gs          โค้ด Apps Script: API (doGet/doPost) + ตรรกะคลังทั้งหมด
appsscript.json  สิทธิ์สคริปต์ (สเปรดชีต + web app)
.clasp.json      scriptId สำหรับ clasp
.claspignore     ไม่ดันไฟล์หน้าเว็บขึ้น Apps Script (API เท่านั้น)
index.html       หน้าแดชบอร์ดผู้ดูแล (static)
withdraw.html    หน้าเบิกของ (static)
printer.html     หน้าแจ้งเติมเงิน Printer (static)
config.js        เก็บ URL ของ API — แก้ที่เดียวเมื่อ deploy ใหม่
chat-config.local.gs  เก็บ Webhook URL ของ Google Chat (`CHAT_WEBHOOK_URL` และ `PRINTER_WEBHOOK_URL`) — ไฟล์ลับ อยู่ใน .gitignore ห้าม commit
README.md        ไฟล์นี้
```

## การเรียก API
ทุกฟังก์ชันเรียกผ่าน URL เดียว:

- **อ่านข้อมูล (GET):** `?action=getDashboard` / `getItemList` / `getNextItemCode` / `getNextAssetCode`
- **เขียนข้อมูล (POST):** body เป็น JSON `{ "action":"saveItem", "data":{...} }` (Content-Type: text/plain)
- **สำรองเมื่อ CORS มีปัญหา (GET + JSONP):** `?action=...&callback=myFunc`

action ที่รองรับ: `getDashboard, getItemList, getNextItemCode, getNextAssetCode, saveItem, deleteItem,
saveAsset, deleteAsset, recordTransaction, recordBatch, recordWithdrawalBatch, recordPrinterTopup, deletePrinterTopup,
importItems, importItemsFromUrl, importItemsFromText, setup`

ตอบกลับเป็น JSON รูปแบบ `{ "ok": true, "result": ... }` หรือ `{ "ok": false, "error": "..." }`

## เมื่อต้องการแก้ไข/ deploy ใหม่
```powershell
clasp push --force                 # ดันโค้ดขึ้น Apps Script
clasp version "คำอธิบาย"
clasp deploy -d "คำอธิบาย"         # ได้ URL ใหม่ → วางลงใน config.js
git add -A ; git commit -m "..." ; git push
```
หน้าเว็บอัปเดตทันทีที่ `git push` (GitHub Pages build เอง)
> หมายเหตุ: เมื่อแก้ `config.js` ให้เพิ่ม `?v=` เลขใหม่ที่แท็ก `<script src="config.js?v=...">`
> ใน `index.html` และ `withdraw.html` ด้วย เพื่อไม่ให้เบราว์เซอร์ใช้ไฟล์เก่าจากแคช

## แจ้งเตือน Google Chat ตอนเบิกของ
เมื่อมีการเบิกออก (หน้า `withdraw.html`, แดชบอร์ดแบบหลายรายการ, และปรับยอดรายการเดียว)
ระบบจะส่งข้อความหา Google Chat space ของผู้ดูแล **หลังตัดสต็อกสำเร็จ** โดยอัตโนมัติ

- Webhook URL เก็บใน `chat-config.local.gs` (ไฟล์นี้ถูก `.gitignore` → ไม่ขึ้น GitHub)
- `clasp push --force` จะส่งไฟล์นี้ขึ้น Apps Script ด้วย (ไม่ต้องแก้ `appsscript.json`)
- ถ้าไม่พบไฟล์ หรือ Chat ส่งไม่ได้ ระบบจะ **ไม่ทำให้การเบิกพลาด** — มีแค่ log ใน Apps Script
- ต้องการปิดการแจ้งเตือน: ลบ/เปลี่ยนค่าตัวแปร `CHAT_WEBHOOK_URL` ในไฟล์นั้น แล้ว push ใหม่

ข้อความที่ส่งประกอบด้วย: เลขที่ชุดรายการ, เวลา, ผู้เบิก, **อีเมลผู้เบิก** (กรอกเพิ่มได้ในฟอร์ม ไม่บังคับ),
หน่วยงาน, รายการที่เบิก + คงเหลือใหม่, หมายเหตุ, ช่องทางที่เบิก และลิงก์แดชบอร์ด
(ตัดแสดงผลไม่เกิน 20 รายการแรกต่อข้อความ)
อีเมลที่กรอกจะถูกเก็บในคอลัมน์ `Email` ของแท็บ `Transactions` ด้วย (ระบบ `setup()` จะเพิ่มคอลัมน์ให้เอง)

## แจ้งเติมเงิน Printer
หน้า **`printer.html`** (เปิดจากลิงก์ **🖨️ แจ้งเติมเงิน Printer** บนหัวเว็บแดชบอร์ด) เป็นฟอร์มแจ้งเติมเงิน Printer และแสดงประวัติการเติมเงินย้อนหลัง (แยกจากหน้าแดชบอร์ด เหมือนหน้าเบิกพัสดุ)

- ฟิลด์: **อีเมลผู้ขอเติม (บังคับ + ตรวจรูปแบบ)**, ชื่อผู้ขอเติม (ไม่บังคับ), **จำนวนเงินที่เติม (บังคับ เลือก 500 / 1,000 / 1,500 / 2,000 บาท)**, เงินเหลือเท่าไหร่ (ไม่บังคับ), วันที่ + เวลา (ค่าเริ่มต้นเป็นเวลาปัจจุบัน แก้ไขได้), หมายเหตุ (ไม่บังคับ)
- อีเมลผู้ขอเติมต้องเป็นอีเมลในรายชื่อที่อนุญาต (ดูรายชื่อที่ `Code.gs` / `index.html` / `printer.html`) ถ้าไม่ตรงจะถูกปฏิเสธ จึงไม่สามารถสร้างรายการแจ้งเติมเงินได้
- บันทึกประวัติลงแท็บ **`PrinterTopups`** แยกจากประวัติการยืม–คืนครุภัณฑ์ (`AssetLoans`) โดยสิ้นเชิง
  คอลัมน์: `TopupID, Date, Time, Requester, Email, Amount, Remaining, Note, CreatedAt` (`Date` / `Time` เก็บเป็นข้อความ `yyyy-MM-dd` / `HH:mm`)
- ส่งข้อความแจ้งเตือนไป Google Chat Space ที่ webhook `PRINTER_WEBHOOK_URL` ชี้อยู่ (เก็บใน `chat-config.local.gs` เช่นเดียวกับ `CHAT_WEBHOOK_URL`)
  ข้อความเป็นการ์ด (Cards v2) แสดง **จำนวนเงินที่เติม / อีเมล / ชื่อผู้ขอเติม** เป็นตัวอักษรสีแดง, เงินคงเหลือ, วันที่, เวลา, หมายเหตุ
- คลิกที่ **อีเมลผู้ขอเติม** (ในข้อความ Chat หรือในตารางประวัติ) → เปิด `https://chat.google.com/dm/<email>` เพื่อสนทนากับผู้ขอใน Google Chat
  (ปุ่มในการ์ดไม่ใช้งานได้ เพราะข้อความแจ้งเตือนถูกส่งผ่าน incoming webhook เป็น one-way)
  (ลิงก์นี้ต้องอยู่บนเครื่องที่ล็อกอินเข้าสู่ Google Chat; ถ้าไม่สนับสนุนเงื่อนไขนี้ แนะนำ fallback เช่น `mailto:` / mention)
- ถ้าส่ง Chat ไม่สำเร็จ ระบบยังบันทึกประวัติลงชีตให้ และแจ้งเตือนบนหน้าเว็บ

## ข้อมูล
ผูกกับ Google Spreadsheet ID `11voKZ1nFezcgt5Jz2SaBNs4-th7V7xrNKZ2fkz1Fsqo`
(แท็บ `Inventory`, `Transactions`, `Assets`, `Settings`, `PrinterTopups` ถูกสร้างอัตโนมัติ)
