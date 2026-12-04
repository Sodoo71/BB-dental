# BB Dental V2 — системийн аудит

**Огноо:** 2026-11-27  
**Аудитын төрөл:** одоогийн working tree-д хийсэн read-only source audit  
**Төлөв:** код болон өгөгдлийн санг өөрчлөөгүй; аудитын баримтжуулалтыг шинээр үүсгэсэн.

## Удирдлагын хураангуй

BB Dental V2 нь Next.js App Router, React, TypeScript, Prisma/PostgreSQL дээр ажиллах нийтийн booking болон ажилтны ERP систем. Кодын шалгалтаар `ADMIN`, `DOCTOR`, `RECEPTION` гэсэн гурван ажилтны role байна. Нийтийн хэрэглэгч booking, booking lookup, бүртгэл/нэвтрэлтийн урсгал ашиглаж болох боловч нэвтэрдэг `USER` эсвэл `PATIENT` role, өвчтөний өөрийн кабинет илрээгүй.

Үндсэн үйлдлүүдийн handler, route болон Prisma-д хандах зам кодод тодорхойлогдсон. Гэхдээ энэхүү аудитад браузерын бүх товчийг дарж, бодит database эсвэл live интеграцтай холбон туршаагүй. Тиймээс “handler байна” гэдэг нь production-д ажилласны баталгаа биш. Тодорхой алдаа/эрсдэлүүд:

1. **HIGH:** `DOCTOR`-ийн global search нь `patientScope` хэрэглэхгүйгээр өвчтөн, үзлэг, эмчилгээ, авлагын өгөгдөл буцаах боломжтой.
2. **HIGH:** нийтийн `returning-contact` API нь утас эзэмшигчийг баталгаажуулахгүйгээр өвчтөн болон асран хамгаалагчийн мэдээлэл буцаана.
3. **HIGH:** invoice-ийн `discount` талбар нийт дүнг бодоход хасагддаггүй.
4. **MEDIUM:** intercom `HANDOFF_INVOICE` хүсэлт нь runtime schema validation-гүйгээр draft invoice үүсгэхэд ашиглагдана.
5. **MEDIUM:** dashboard-ийн орлого, авлага, refund үзүүлэлтүүд хугацаа/төлөвийн өөр өөр суурьтай; invoice discount нь бодит тооцоонд ороогүй.
6. **MEDIUM:** 11–12 хуваарилалттай төлбөрийн idempotent retry нь түлхүүрийг lexicographic дарааллаар харьцуулснаас хүчинтэй retry-г буцаах эрсдэлтэй.
7. **MEDIUM:** tariff import нь файл/мөрийн илэрхий хязгааргүй, transaction-гүй мөр мөрөөр бичдэг.

Нэмэлт дэлгэрэнгүй:

- [UI хуудас, role ба үйлдлийн аудит](docs/code-audit/01-pages-ui-actions.md)
- [API, authentication, authorization ба security](docs/code-audit/02-api-auth-security.md)
- [Prisma schema, ER diagram ба санхүү](docs/code-audit/03-database-finance.md)
- [Business workflow, UI/UX, QA ба кодын чанар](docs/code-audit/04-workflows-qa-quality.md)

## Хүрээ, аргачлал ба хязгаарлалт

- Route/component/API/schema, тэдгээрийн handler-ийг уншиж, frontend-ийн API дуудлагыг backend-ийн route dispatch болон Prisma query-тэй тулгав.
- Үндсэн route, resource, action тус бүрийн зориулалт ба кодын замыг тайланд оруулав. Хүснэгтэн UI-д өгөгдлөөс үүсэх мөр бүрийн ижил action товчийг нэг control type гэж тооцсон; жишээ нь өвчтөн бүрийн “Карт харах” товчийг бүх өвчтөнөөр давтаж жагсаагаагүй.
- UI control бүрийг browser дээр дарж шалгаагүй. API-ийн success/error response-ийг live серверээр баталгаажуулаагүй.
- Нууц агуулж болзошгүй `.env` файлыг уншаагүй; нууц утга тайланд байхгүй.
- Migration, seed, database query/update, production өгөгдлийн өөрчлөлт хийгээгүй. Dependency суулгаагүй.
- Ажлын эхэнд Git working tree цэвэр биш байсан: өмнөх өөрчлөлттэй/untracked application файлууд, өөрчлөгдсөн API/lib/package файлууд болон устсан test файлууд байв. Аудит тэдгээрийг буцаагаагүй. Энэ тайлан одоогийн working tree-г дүрсэлнэ; clean release commit-тэй яг ижил гэж батлаагүй.
- `docs/` дахь өмнөх тайлангуудыг одоогийн кодын баталгаа гэж үзээгүй.

## Role / permission matrix — хураангуй

| Эрх                | UI route / боломж                                                                                                                                     | API-ийн кодоор тогтоосон гол хязгаар                                                                                | Төлөв                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **ADMIN**          | Тайлан, календарь, өвчтөн, эмчилгээ, санхүү, бараа материал, тохиргоо; нэмэлтээр ажилтан, эмч, үйлчилгээ, audit, цаг/чөлөө, төлбөр, queue зэрэг route | Зарим resource болон report/export нь зөвхөн ADMIN; бусад write үйлдэл тус тусын role gate-тэй                      | Хэрэгжсэн; runtime шалгаагүй                      |
| **DOCTOR**         | Dashboard, календарь, өвчтөний карт, эмчилгээ, ажлын цаг; чөлөө болон профайл руу URL-аар                                                             | Өөрийн эмчийн ID, өвчтөний хамаарал/шилжүүлгээр scope хийх ёстой. Global search дээр scope алдсан HIGH finding бий  | Хэрэгжсэн; scope-ийн нэг зөрчил кодоор батлагдсан |
| **RECEPTION**      | Dashboard, цаг, дараалал, өвчтөн, POS; visits, transactions, receivables, notifications нэмэлт route                                                  | `/api/reception/*` нь RECEPTION-only. Клиникийн мэдээлэл болон төлбөрийн legacy endpoint-үүд хязгаарлагдана         | Хэрэгжсэн; runtime шалгаагүй                      |
| **USER / PATIENT** | Нийтийн `/`, `/booking`, `/my-bookings`; login/register нь ажилтны портал                                                                             | Authenticated patient role/кабинет байхгүй. Booking lookup утсаар; хэрэглэгч өөрөө booking цуцлах/засах UI илрээгүй | Нийтийн хэсэг байна; patient portal байхгүй       |

Дэлгэрэнгүй role navigation болон API authorization-ийг [01](docs/code-audit/01-pages-ui-actions.md), [02](docs/code-audit/02-api-auth-security.md)-оос үзнэ.

## Онцлох security болон мөнгөний эрсдэл

Энэ бол хамгаалалтын аудит; халдлага хийх заавар/алхам оруулаагүй. Severity нь кодын нөлөөлөлд тулгуурласан бөгөөд бодит өгөгдөл өртсөн гэсэн үг биш.

| Severity       | Finding                                                                                            | Кодын нотолгоо                                                        | Үндсэн нөлөө                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **HIGH**       | Doctor global search-д өвчтөний scope хэрэгжээгүй                                                  | `app/api/erp/global-search/route.ts:8-83`; scope: `lib/auth.ts:70-88` | Өвчтөний холбоо барих, үзлэг/эмчилгээ, авлагын мэдээлэл илүү өргөн хүрээнд буцах эрсдэл |
| **HIGH**       | Нийтийн returning-contact API утас эзэмшигчийг баталгаажуулахгүйгээр профайл өгөгдөл буцаана       | `app/api/public/[action]/route.ts:159-179`                            | Нэр, төрсөн огноо, хүйс, асран хамгаалагчийн өгөгдөл задрах эрсдэл                      |
| **HIGH**       | Invoice discount нийт дүнгээс хасагдахгүй                                                          | `lib/reception.ts:219-248`; `prisma/schema.prisma:385-403`            | Хөнгөлөлттэй invoice-ийн төлбөрийн дүн буруу байх                                       |
| **MEDIUM**     | Intercom handoff нь caller-аас ирсэн утгыг runtime schema validation-гүй draft invoice-д хэрэглэнэ | `app/api/erp/intercom/route.ts:67-126,157-171`                        | Буруу/итгэлгүй мэдээлэлтэй draft санхүүгийн бүртгэл үүсэх                               |
| **MEDIUM**     | Tariff import хязгааргүй файл уншиж, transaction-гүйгээр мөр бүрийг бичнэ                          | `app/api/erp/tariff/import/route.ts:6-84`                             | Нөөц их зарцуулах, import дундаас алдахад хэсэгчилсэн өөрчлөлт үлдэх                    |
| **MEDIUM**     | 11–12 allocation retry-ийн ordering зөрөх боломжтой                                                | `lib/reception.ts:258-276`; `lib/reception-domain.ts:78-84`           | Зөв retry-г idempotent давхардал гэж танихгүй байх                                      |
| **LOW–MEDIUM** | Login limit зөвхөн phone-д суурилсан тул тухайн дугаарт түр нэвтрэх саад үүсгэж болох              | `app/api/auth/[action]/route.ts:90-93`; `lib/auth.ts:59-68`           | Нэг хэрэглэгчид чиглэсэн availability эрсдэл                                            |

Бусад security хүснэгт болон зөвлөмж [02-api-auth-security.md](docs/code-audit/02-api-auth-security.md)-д байна.

## Эцсийн статистик

| Үзүүлэлт                                       | Аудитаар баталгаажсан тоо / төлөв                                                                                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Шинжилсэн файлын тоо                           | Бүх уншсан файлын unique тоог instrumentation хийгээгүй тул **яг тоо тодорхойгүй**; хийсвэр тоо өгөөгүй                                                          |
| App page route pattern                         | **8**: нийтийн/auth/booking болон ERP optional catch-all                                                                                                         |
| ERP destination                                | **24** (dashboard + section destinations, source audit-ийн route count)                                                                                          |
| UI action бүлэг                                | **16** өөр төрлийн бүлэг; өгөгдлөөс давтагддаг товчны нийт instance тоог route-ийн live өгөгдөлгүйгээр тоолох боломжгүй                                          |
| API handler file                               | **13** `route.ts` файл                                                                                                                                           |
| API dispatch branch                            | **127** method/resource/action branch (динамик ID, optional path зэргийг багтаасан URL-ийн unique count биш)                                                     |
| Prisma model                                   | **29**                                                                                                                                                           |
| Тестийн харагдах эх сурвалж                    | **2** E2E spec; **6** тусгай test script                                                                                                                         |
| Ажилласан гэж runtime баталгаажсан control/API | Энэ аудитад **0** — browser/test/db ажиллагаа зориудаар ажиллуулаагүй                                                                                            |
| Кодод handler/route нь тодорхойлогдсон         | Олон нийтэд болон ERP-д шаардлагатай гол workflow-ууд; дээрх **127 dispatch branch** гэсэн тодорхойлолтоор                                                       |
| Дутуу/байхгүй                                  | Нэвтэрдэг USER/PATIENT role/portal; public хэрэглэгчийн booking засах/цуцлах UI; commission хувь тооцох schema/formula кодын шалгалтаар олдоогүй                 |
| Ажиллахгүй байх магадлал өндөр                 | Invoice discount тооцоонд хэрэгжээгүй; Doctor global search scope зөрүү; 11–12 allocation retry edge case                                                        |
| Баталгаажаагүй                                 | Production эрх, өгөгдөл, migration state, external Telegram/Cloudinary/SMTP, database concurrency, бүх responsive/keyboard/modal болон бүх API-ийн live response |

**Энэ тайлан нь кодын хэрэгжилтийн зураглал ба эрсдэлийн аудит юм. Production readiness, penetration test эсвэл санхүүгийн бүртгэлийн нийцлийн гэрчилгээ биш.**
