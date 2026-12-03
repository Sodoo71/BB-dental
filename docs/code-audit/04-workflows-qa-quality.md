# 04 — Workflow, UI/UX, QA ба кодын чанар

## Business workflow-ийн кодын trace

Доорх алхам нь source-д харагдах урсгал. Алхам тутмын request/response-ийг live UI болон database-д ажиллуулж шалгаагүй.

### A. Өвчтөн бүртгэх

1. Reception list/quick action-оос “Шинэ өвчтөн бүртгэх” modal, эсвэл workspace patient module-ийн add action нээнэ (`app/erp/reception.tsx:587-641,1458-1480`; `app/erp/workspace.tsx:810-887`).
2. `EntityForm` нь нэр, phone, төрсөн огноо, gender, guardian, address талбар гаргана. Reception хувилбарт allergy/medical history байхгүй (`app/erp/patient-fields.ts`; `reception.tsx:1452-1465`).
3. HTML required/maxlength болон API Zod validation ажиллана. Patient schema нь phone normalization/validation ашиглана (`lib/validation.ts:26-38`; `lib/domain.ts:25-29`).
4. Submit нь `POST /api/erp/patients` явуулна; засвар бол `PATCH /api/erp/patients/{id}` (`reception.tsx:1452-1470`; `workspace.tsx:1600-1640`).
5. Backend session, role, schema шалгана. Reception-аас ирсэн payload-д `allergies`, `medicalHistory` хасагдаж, эдгээр clinical field хадгалагдсаныг demographic edit өөрчлөхгүй (`app/api/erp/[...path]/route.ts:1123-1125,1335-1340`).
6. Backend Patient model-д create/update хийнэ; phone unique тул давхардал conflict болно (`prisma/schema.prisma:138-159`; API POST/PATCH patient branch `app/api/erp/[...path]/route.ts`).
7. Frontend API алдааг form-д харуулна; амжилтад `saved()` refresh/toast flow-г эхлүүлнэ (`workspace.tsx:1600-1640`; `ui.tsx:630-815`).
8. Patient table-ээс “Карт харах” нь `GET /api/erp/patients/{id}` дуудна (`workspace.tsx:2240-2289` болон list action).
9. Detail card нь role/scope-т таарсан эмнэлгийн мэдээлэл, эмчилгээ, note, odontogram харуулна.

**Төлөв:** source flow бүрэн тодорхой; database insert, toast, list refresh-ийн runtime шалгалт хийгдээгүй.

### B. Цаг захиалах

1. Нийтийн хэрэглэгч `/booking` руу орно. Алхам 1 public catalog-аас service сонгоно (`public-clinic.tsx:73-76,283-350`).
2. Алхам 2-д eligible doctor, date, time сонгоно. UI `/api/public/suggestions`-аар slot хүснэ; календар `/api/public/calendar` ашиглаж болно (`public-clinic.tsx:141-150,352-527`; `availability-calendar.tsx:34-102`).
3. Алхам 3-д нэр, phone, optional note оруулна; phone/profile урсгал нь public contact session-тэй холбоотой байж болно.
4. Submit `POST /api/public/booking`; API booking schema/available-time-г шалгаж, `createBooking`-ийг дуудна (`app/api/public/[action]/route.ts:154-235`; `lib/booking.ts:25-54,66-165`).
5. `createBooking` нь doctor scheduling lock авч, transaction дотор availability-г дахин тооцож, patient-ийг phone-оор upsert, appointment үүсгэнэ (`lib/booking.ts:66-165`).
6. UI validation/API error, no-slots, loading эсвэл success confirmation харуулна (`public-clinic.tsx:564-705`).
7. Telegram/notification delivery нь live орчны secret/config болон provider-оос хамаарах тул энд баталгаажаагүй.

**Төлөв:** давхар booking-ээс сэргийлэх server logic source-д байна; цагийн zone/production concurrency live-тест хийгдээгүй.

### C. Эмнэлэгт ирэх ба Queue

1. Reception patient/appointment list-ээс хүнээ хайж, карт/захиалгыг сонгоно (`reception.tsx:675-822,917-960`).
2. “Ирлээ”/check-in action нь `POST /api/reception/check-in` дуудна.
3. Сервер Reception role шалгаад appointment/doctor болон ижил өдрийн queue-г lock хийнэ, `QueueEntry` нэмж, appointment status-ийг `ARRIVED` болгоно (`lib/reception.ts:61-130`).
4. Queue status action нь `POST /api/reception/queue-status`; transition rule/date шалгаж хүлээж буй → дуудсан/эхэлсэн/дууссан зэрэг төлөв шилжүүлнэ (`lib/reception.ts:138-169`).
5. Reception dashboard болон queue view refresh/poll хийж шинэ төлөв харуулна (`reception.tsx:230-381`).
6. Queue completion нь Appointment-г автоматаар `COMPLETED` болгохгүй; төлбөр/нэхэмжлэх үүсгэхгүй. Эдгээр нь тусдаа action.

**Төлөв:** алхам/модель холбоос source-д байна; live arrival/queue state баталгаажаагүй.

### D. Эмчилгээ хийх ба бүртгэх

1. Patient card, appointment row эсвэл treatment module-оос patient/appointment сонгоно.
2. “Эмчилгээ бүртгэх” form нь tooth, diagnosis, procedure, service, doctor, amount зэрэг утга хүлээн авна (`workspace.tsx` treatment modal; `ui.tsx:630-815`).
3. Submit `POST /api/erp/treatments` дуудна.
4. Backend Zod validation болон patient access, doctor ownership, appointment–patient–doctor–service consistency шалгана (`app/api/erp/[...path]/route.ts:1209-1230`).
5. `Treatment` model-д онош, процедур, огноо, үнэ хадгална (`prisma/schema.prisma:196-216`).
6. BOM материалын consumption нь дараах best-effort ажил; `lib/bom.ts:117-120` дээр алдааг залгидаг. Энэ нь treatment хадгалалт амжилттай болсон ч inventory consumption failure хэрэглэгчид ил тод харагдахгүй байж болох бизнесийн хязгаар.
7. Treatment үүссэнээр payment автоматаар авсан гэсэн үг биш. Reception-ийн invoice/POS нь invoiceable treatments-ийг тусдаа workflow-оор нэхэмжилнэ (`lib/reception.ts:171-251`).

**Төлөв:** эмчилгээний хадгалалт/permission source-д байна; BOM ба billing synchronization live баталгаажаагүй.

### E. Төлбөр, invoice, cashier

1. Reception POS-д draft invoice үүсгэнэ (`POST /api/reception/invoice-create`), invoice мөрийг нэмж/хасаж, finalize хийнэ (`invoice-remove-item`, `invoice-finalize`).
2. Finalize нь invoice line-ийн `quantity × unitPrice` нийлбэрээр total үүсгэнэ; `discount` хэрэгжээгүй.
3. Касс нээлттэй байх үед cashier төлбөрийн method болон нэг/олон allocation сонгож `POST /api/reception/collect` явуулна.
4. Backend 1–12 эерэг allocation болон нийт дүнгийн тэнцлийг шалгана; cashier, invoice, method lock авна; invoice үлдэгдэл, enabled method/reference/idempotency-г шалгаад Payment мөр(үүд)-ийг transaction дотор үүсгэнэ (`lib/reception.ts:253-356`; `reception-domain.ts:65-84`).
5. Амжилтад receipt/refresh; алдаанд form feedback гарах ёстой. Browser/network/DB-аар шалгаагүй.
6. Payment-ийг Reception legacy create/delete route-оос хийхгүй; Admin void flow өөр permission-тэй. Шинэ POS Payment mutation нь invoice/cash session холбоостой.
7. Refund button нь `RefundRequest` хүсэлт үүсгэнэ. Энэ нь payment gateway/bank руу буцаалт гүйцэтгэхгүй (`lib/reception.ts:421-443`).

**Төлөв:** ledger, idempotency, locks source-д байна; discount, retry edge case болон production reconciliation-ийн эрсдэлийг [03](03-database-finance.md)-д жагсаав.

### F. Өдөр/касс хаах

1. Reception cash tab-аас CashSession нээнэ; opening cash бүртгэнэ (`POST /api/reception/cash-open`).
2. Төлбөрүүдийн CASH дүн, withdrawal мөрүүд session-д холбогдоно.
3. Зарлага/withdrawal хүсэлтэд amount/reason өгч `POST /api/reception/cash-withdraw` явуулна.
4. Close үед cashier actual cash оруулна; сервер expected cash-ийг opening + nonvoided CASH payments − withdrawals гэж тооцно.
5. Зөрүү `actual − expected`; зөрүүтэй үед тайлбар шаардаж CashSession-д хаалтын үзүүлэлт хадгална (`lib/reception.ts:373-418`, `lib/reception-domain.ts:54-64`).
6. Close report/dashboard нь тусдаа query/filter definition ашиглаж болох тул report “collected” болон session balance ижил хэмжүүр гэж үзэхгүй.

**Төлөв:** source workflow байгаа; нэг cashier-ийн зэрэг нээлттэй session-ийг schema unique constraint бус application locking хамгаалдаг. DB concurrency баталгаажаагүй.

## UI/UX аудит

### Ажиглагдсан сайн талууд (source-level)

- Монгол хэлтэй role-specific menu, public booking wizard, loading/error/empty states бүхий олон form/list байна.
- `aria-label`, `aria-describedby`, `aria-invalid`, focus-visible styles болон named table regions олон shared control-д байна.
- Reception хүснэгтүүд horizontal scrolling ашигладаг; хөндлөн scroll-ийг page-wide overflow гэж андуурахгүй байх.
- Patient card-ийн odontogram `readOnly`-г Reception дээр ашиглаж, treatment action-ыг нуух pattern байна.
- Modal form busy үед cancel/close хаах guard, submit busy state байгаа.

### Өндөр итгэлтэй асуудал

| Түвшин     | Асуудал                                                                     | Нотолгоо                                                                 | Нөлөө                                                            |
| ---------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| MEDIUM     | Command palette dialog accessible name, focus trap/return focus харагдахгүй | `app/components/command-palette.tsx:31-38,112-114`                       | Screen reader/keyboard хэрэглэгч overlay-г бүрэн удирдахгүй байх |
| MEDIUM     | Doctor intercom `try/finally` нь error catch/user feedback-гүй              | `app/erp/doctor-home.tsx:292-378`; throw helper `app/erp/ui.tsx:133-149` | Request failure үед мэдэгдэлгүй/Unhandled rejection байх         |
| LOW–MEDIUM | Command-palette search failure “үр дүн олдсонгүй” мэт болох боломжтой       | `app/components/command-palette.tsx:48-70,129-133`                       | Хэрэглэгч серверийн алдааг хайлтын үр дүнгүй гэж ойлгоно         |
| LOW        | ERP catch-all route том, resource/verb dispatch нэг файлд төвлөрсөн         | `app/api/erp/[...path]/route.ts:88-1620`                                 | Permission review болон өөрчлөлтийн maintainability буурна       |
| MEDIUM     | Tariff import size/row guard ба transaction тодорхойгүй                     | `app/api/erp/tariff/import/route.ts:6-84`                                | Дутуу import/нөөцийн ачаалал                                     |

### Үзлэг хийгдээгүй UX хэмжүүр

- Button-ийн touch target, contrast ratio, font rendering, modal scroll trapping, screen-reader semantics, keyboard tab order, actual mobile layout/overflow-г энэ аудитад хэмжээгүй.
- Empty/loading/error state component-ууд source дээр харагддаг ч бүх route дээр бүх state-ийг үүсгэн ажиглаагүй.
- Бүх icon button, tooltip, native date picker болон dynamic menu-г runtime дээр нэг бүрчлэн шалгаагүй.
- Public booking/calendar source нь breakpoint-тэй ч mobile usability-г browser хэмжилтээр баталгаажуулаагүй.

## Кодын чанар ба maintainability

1. **Catch-all API төвлөрөл:** 4 HTTP verb, олон resource/action нэг handler module-д 1500+ мөрөөр байрладаг (`app/api/erp/[...path]/route.ts:88-1620`). Шинэ route нэмэх бүрт handler, role guard, validation, audit consistency алдах эрсдэлийг өсгөнө.
2. **Type assertion runtime validation биш:** Intercom body TypeScript cast хийгдсэн; JSON зөв parse болсон нь field төрөл/бизнесийн нөхцөл зөв гэдгийг батлахгүй (`app/api/erp/intercom/route.ts:67-82`).
3. **Tariff import atomic биш:** row-by-row mutation; transaction алга (`app/api/erp/tariff/import/route.ts:27-84`).
4. **Best-effort inventory side effect:** BOM consumption failure-г залгидаг (`lib/bom.ts:117-120`); API success ба stock ledger төлөв зөрөх боломжтой.
5. **DB төрлийн хатуу байдал:** Status/date/amount-ын зарим field `String`/`Int`; enum/check/FK байхгүй хэсэг их. Хүчингүй direct write-ийг DB өөрөө бүрэн хаахгүй.
6. **Test command зөрүү:** `package.json:19` `tsx --test tests/*.test.ts` гэдэг боловч current working tree-д `tests/` хавтас/`*.test.ts` олдоогүй; E2E нь `e2e/` дор, бусад тест `scripts/` дор байна.
7. **TypeScript `any`:** API болон `lib` хүрээнд `any`, `as any`, `@ts-ignore`, `eslint-disable` match олдоогүй. Бүх app/project-ийн global count хийгээгүй; тиймээс “төсөлд any байхгүй” гэж дүгнэхгүй.
8. **N+1 / query performance:** Database workload/profile, query count, production өгөгдлийн хэмжээ байхгүй тул N+1, latency, memory issue-г баталж/үгүйсгэж чадахгүй.
9. **Error feedback consistency:** Зарим action local error/toast-той; intercom болон global search дээрх дээрх exception-ууд user-facing failure мэдээллээ алддаг.

## QA / тестийн төлөв

| Шалгалт                 | Энэ аудитын үр дүн | Тайлбар                                                                                                                  |
| ----------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| TypeScript              | Ажиллуулаагүй      | Энэ даалгаварт code өөрчлөлт хийхгүй; зөвхөн Markdown үүсгэсэн                                                           |
| Production build        | Ажиллуулаагүй      | Өгөгдөл/код өөрчлөлтгүй; build логыг энэ аудитад шинэчлээгүй                                                             |
| ESLint                  | Ажиллуулаагүй      | Workspace-д өмнө нь үлдсэн зөрчил байгаа эсэхийг шинээр батлаагүй                                                        |
| Unit test directory     | Олдоогүй           | `package.json` script mismatch байж болох; command ажиллуулаагүй                                                         |
| E2E                     | Ажиллуулаагүй      | `playwright.config.ts:4-14` тусдаа localhost `_test` DB шаарддаг; DB үүсгэх/өөрчлөхгүй байх хүсэлтийг хүндэтгэв          |
| Test scripts            | Source дээр байна  | `scripts/test-reception.mjs`, `test-reception-browser.mjs`, `test-v2-workflows.mjs` зэрэг; энэ audit-д execute хийгээгүй |
| Browser/keyboard/mobile | Ажиллуулаагүй      | Authenticated session болон тестийн өгөгдөл шаарддаг бүх flow-г баталгаажаагүй                                           |
| Database/migration      | Ажиллуулаагүй      | Production ба тусгаар тестийн DB аль алинд холбогдоогүй                                                                  |
| External services       | Ажиллуулаагүй      | Telegram, Cloudinary, SMTP, PDF delivery runtime нь unverified                                                           |

Энэ файлын “source дээр байгаа” гэдэг нь зөвхөн code path-ийг олсон гэсэн утгатай; automated test pass, UI click pass эсвэл production success гэсэн баталгаа биш.
