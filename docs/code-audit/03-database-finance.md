# 03 — Prisma schema, өгөгдлийн холбоос ба санхүү

## Database ерөнхий зураглал

`prisma/schema.prisma` PostgreSQL provider ашигладаг. Schema-д **29 model**, **4 enum**, **34 FK-bearing relation fields** (inverse талуудыг оруулбал 37 `@relation` annotation), **6 explicit delete action**, **14 unique constraint primary key-ээс гадуур**, **22 secondary index** байна. Энэ нь зөвхөн schema source-ийн тооллого; production database-ийн бодит constraint/migration state шалгагдаагүй.

### Enum

| Enum                | Утга                                                                   | Тайлбар                |
| ------------------- | ---------------------------------------------------------------------- | ---------------------- |
| `Role`              | `ADMIN`, `DOCTOR`, `RECEPTION`                                         | Ажилтны эрх            |
| `ApprovalStatus`    | `PENDING`, `APPROVED`, `REJECTED`                                      | Account approval       |
| `AppointmentStatus` | `PENDING`, `CONFIRMED`, `ARRIVED`, `COMPLETED`, `CANCELLED`, `NO_SHOW` | Appointment lifecycle  |
| `PaymentMethod`     | `CASH`, `CARD`, `TRANSFER`, `QPAY`                                     | Төлбөрийн үндсэн төрөл |

Schema line: `prisma/schema.prisma:10-35`.

### Бүх model-ийн scalar field-үүд

`?` нь nullable, `[]` нь array, `=...` нь schema default. ID нь `String @id @default(uuid())` гэж тэмдэглэснээс бусад тохиолдолд UUID string байна. `createdAt`-ын `now()` нь database default.

| Model / source                       | Field-үүд (төрөл, default/nullability)                                                                                                                                                                                                                                                                                                                                                                                                 | Зориулалт                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **User** `:38-55`                    | `id String`; `name String`; `phone String @unique`; `email String? @unique`; `telegramChatId String=""`; `approvalStatus ApprovalStatus=APPROVED`; `approvedById String?`; `approvedAt DateTime?`; `passwordHash String`; `role Role`; `active Boolean=true`; `createdAt DateTime=now`                                                                                                                                                 | Ажилтны account, contact, role, approval, password hash, идэвх             |
| **Session** `:57-65`                 | `id String`; `tokenHash String @unique`; `userId String`; `expiresAt DateTime`                                                                                                                                                                                                                                                                                                                                                         | Нэвтэрсэн session-ийн hash болон expiry                                    |
| **RateLimit** `:67-71`               | `key String @id`; `count Int=1`; `expiresAt DateTime`                                                                                                                                                                                                                                                                                                                                                                                  | Rate limit bucket                                                          |
| **Doctor** `:73-90`                  | `id String`; `userId String? @unique`; `name String`; `specialty String`; `bio String=""`; `imageUrl String=""`; `telegramChatId String=""`; `active Boolean=true`; `sortOrder Int=0`                                                                                                                                                                                                                                                  | Эмчийн ажиллах/нийтийн танилцуулга; optional User account                  |
| **Schedule** `:92-100`               | `id String`; `doctorId String`; `weekday Int`; `startTime String`; `endTime String`                                                                                                                                                                                                                                                                                                                                                    | Долоо хоногийн давтамжит хуваарь                                           |
| **Leave** `:103-119`                 | `id String`; `doctorId String`; `date String`; `startTime String="00:00"`; `endTime String="23:59"`; `reason String`; `kind String="BLOCKED_RANGE"`; `status String="APPROVED"`; `reviewedById String?`; `reviewedAt DateTime?`; `replacesId String?`                                                                                                                                                                                  | Чөлөө, түгжсэн/override хугацаа, шийдвэр                                   |
| **Service** `:121-136`               | `id String`; `name String`; `imageUrl String=""`; `category String`; `description String=""`; `price Int`; `duration Int=30`; `doctorIds String[]=[]`; `active Boolean=true`; `sortOrder Int=0`                                                                                                                                                                                                                                        | Үйлчилгээ, үнэ, хугацаа, тохирох эмчийн ID array                           |
| **Patient** `:138-159`               | `id String`; `name String`; `phone String @unique`; `birthDate String=""`; `gender String=""`; `guardianName String=""`; `guardianPhone String=""`; `address String=""`; `allergies String=""`; `medicalHistory String=""`; `active Boolean=true`; `createdAt DateTime=now`                                                                                                                                                            | Өвчтөний таних, холбоо барих, клиникийн мэдээлэл                           |
| **Appointment** `:161-194`           | `id String`; `patientId String`; `doctorId String`; `serviceId String`; `date String`; `startTime String`; `endTime String`; `status AppointmentStatus=PENDING`; `note String=""`; `contactName String=""`; `birthDate String=""`; `gender String=""`; `guardianName String=""`; `guardianPhone String=""`; `bookingContactId String?`; `repeatOfId String?`; `createdById String?`; `createdAt DateTime=now`                          | Цаг товлол, статус, захиалгын үеийн холбоо барих snapshot, давтан цаг      |
| **Treatment** `:196-216`             | `id String`; `patientId String`; `doctorId String`; `serviceId String`; `appointmentId String?`; `tooth Int?`; `diagnosis String`; `procedure String`; `note String=""`; `date String`; `amount Int`; `createdAt DateTime=now`                                                                                                                                                                                                         | Эмчилгээ, онош/үйлдэл, шүдний дугаар, үнэ                                  |
| **Payment** `:218-247`               | `id String`; `patientId String`; `appointmentId String?`; `amount Int`; `method PaymentMethod`; `paymentMethodId String?`; `methodName String=""`; `cashierName String=""`; `receiptBalance Int?`; `note String=""`; `date String`; `createdById String`; `invoiceId String?`; `cashSessionId String?`; `reference String=""`; `idempotencyKey String @unique`; `voidedAt DateTime?`; `voidReason String=""`; `createdAt DateTime=now` | Төлбөрийн ledger row, receipt snapshot, invoice/cash session холболт, void |
| **PaymentMethodOption** `:250-259`   | `id String`; `name String`; `kind PaymentMethod`; `enabled Boolean=true`; `sortOrder Int=0`; `referenceRequired Boolean=false`; `description String=""`                                                                                                                                                                                                                                                                                | Тохируулж болдог payment option                                            |
| **Expense** `:261-269`               | `id String`; `title String`; `category String`; `amount Int`; `date String`; `note String=""`; `createdById String`                                                                                                                                                                                                                                                                                                                    | Зарлага                                                                    |
| **InventoryItem** `:271-281`         | `id String`; `name String`; `sku String @unique`; `unit String="ш"`; `quantity Int=0`; `minimum Int=5`; `supplier String=""`; `active Boolean=true`                                                                                                                                                                                                                                                                                    | Бараа, SKU, үлдэгдэл, доод нөөц                                            |
| **StockMovement** `:283-291`         | `id String`; `itemId String`; `quantity Int`; `reason String`; `createdById String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                                                          | Барааны орлого/зарлагын хөдөлгөөний мөр                                    |
| **Document** `:293-304`              | `id String`; `patientId String`; `title String`; `type String`; `content String`; `consentName String=""`; `consentAt DateTime?`; `createdById String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                       | Өвчтөний баримт, зөвшөөрөл                                                 |
| **Setting** `:306-309`               | `key String @id`; `value String`                                                                                                                                                                                                                                                                                                                                                                                                       | Key/value системийн тохиргоо                                               |
| **AuditLog** `:311-320`              | `id String`; `actorId String`; `action String`; `entity String`; `entityId String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                                                           | Үйлдлийн audit мөр                                                         |
| **PasswordReset** `:322-332`         | `id String`; `tokenHash String @unique`; `userId String`; `expiresAt DateTime`; `usedAt DateTime?`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                                           | Нэг удаагийн password reset token hash                                     |
| **PatientNote** `:334-344`           | `id String`; `patientId String`; `authorId String`; `content String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                                                                         | Өвчтөний дотоод тэмдэглэл                                                  |
| **PatientTransfer** `:346-360`       | `id String`; `patientId String`; `sourceDoctorId String`; `targetDoctorId String`; `reason String`; `createdById String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                     | Өвчтөн эмч хооронд шилжүүлсэн түүх                                         |
| **NurseShift** `:362-371`            | `id String`; `name String`; `date String`; `startTime String`; `endTime String`                                                                                                                                                                                                                                                                                                                                                        | Сувилагчийн ээлж                                                           |
| **BookingContactSession** `:373-381` | `id String`; `tokenHash String @unique`; `phone String`; `profile Json`; `expiresAt DateTime`                                                                                                                                                                                                                                                                                                                                          | Нийтийн booking flow-д хэрэглэгчийн холбоо/profile session                 |
| **Invoice** `:385-403`               | `id String`; `number String @unique`; `patientId String`; `appointmentId String?`; `status String="DRAFT"`; `discount Int=0`; `total Int=0`; `dueDate String`; `createdById String`; `createdAt DateTime=now`; `finalizedAt DateTime?`                                                                                                                                                                                                 | Нэхэмжлэхийн толгой, нийт, discount, төлөв                                 |
| **InvoiceItem** `:405-415`           | `id String`; `invoiceId String`; `treatmentId String? @unique`; `serviceId String`; `description String`; `quantity Int=1`; `unitPrice Int`                                                                                                                                                                                                                                                                                            | Нэхэмжлэхийн мөр, treatment-тай нэг-нэгээр холбоход unique                 |
| **QueueEntry** `:417-434`            | `id String`; `appointmentId String? @unique`; `patientId String`; `doctorId String`; `date String`; `number Int`; `status String="WAITING"`; `arrivedAt DateTime=now`; `calledAt DateTime?`; `startedAt DateTime?`; `completedAt DateTime?`; `createdById String`                                                                                                                                                                      | Өдрийн дараалал, дугаар, timestamp-ууд                                     |
| **CashSession** `:436-449`           | `id String`; `receptionistId String`; `openingCash Int`; `openedAt DateTime=now`; `closedAt DateTime?`; `actualCash Int?`; `expectedCash Int?`; `discrepancy Int?`; `explanation String=""`                                                                                                                                                                                                                                            | Кассын ээлжийн эхлэл/хаалт/зөрүү                                           |
| **CashWithdrawal** `:451-459`        | `id String`; `cashSessionId String`; `amount Int`; `reason String`; `createdById String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                                                     | Кассаас мөнгө гаргасан ledger                                              |
| **RefundRequest** `:461-471`         | `id String`; `paymentId String`; `amount Int`; `reason String`; `status String="REQUESTED"`; `requestedById String`; `createdAt DateTime=now`                                                                                                                                                                                                                                                                                          | Буцаалт хүссэн бүртгэл; өөрөө мөнгө шилжүүлсэн гэсэн үг биш                |

## Relation / FK ба delete behavior

| Parent → Child                                                                                                | Relation field / утга                                                     |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| User → Doctor                                                                                                 | `Doctor.userId`, optional unique                                          |
| User → Session / PasswordReset                                                                                | `userId`; `Session.user` болон `PasswordReset.user` нь explicit `Cascade` |
| User → PatientNote                                                                                            | `authorId`                                                                |
| Doctor → Schedule / Leave                                                                                     | `doctorId`; explicit `Cascade`                                            |
| Doctor → Appointment / Treatment                                                                              | `doctorId`                                                                |
| Doctor → PatientTransfer                                                                                      | `sourceDoctorId`, `targetDoctorId`                                        |
| Patient → Appointment / Treatment / Payment / Invoice / QueueEntry / Document / PatientNote / PatientTransfer | `patientId`                                                               |
| Service → Appointment / Treatment                                                                             | `serviceId`                                                               |
| BookingContactSession → Appointment                                                                           | `bookingContactId`; explicit `SetNull`                                    |
| Appointment → Appointment                                                                                     | `repeatOfId` self relation                                                |
| Appointment → Treatment / Payment / Invoice / QueueEntry                                                      | `appointmentId`; `QueueEntry.appointmentId` unique                        |
| Treatment → InvoiceItem                                                                                       | `treatmentId` optional unique                                             |
| Invoice → InvoiceItem / Payment                                                                               | `invoiceId`                                                               |
| PaymentMethodOption → Payment                                                                                 | `paymentMethodId`; explicit `Restrict`                                    |
| CashSession → Payment / CashWithdrawal                                                                        | `cashSessionId`                                                           |
| Payment → RefundRequest                                                                                       | `paymentId`                                                               |
| InventoryItem → StockMovement                                                                                 | `itemId`                                                                  |

**Explicit delete behavior:** 4 `Cascade` (`Session.user`, `Schedule.doctor`, `Leave.doctor`, `PasswordReset.user`), 1 `SetNull` (`Appointment.bookingContact`), 1 `Restrict` (`Payment.paymentMethod`). Бусад relation дээр explicit `onDelete` заагаагүй бөгөөд Prisma/PostgreSQL default үйлчилнэ. Production DB дээрх actual FK rules-ийг шалгаагүй.

**Plain scalar ID буюу FK биш:** `Payment.createdById`, `Expense.createdById`, `CashSession.receptionistId`, `CashWithdrawal.createdById`, `RefundRequest.requestedById`, `QueueEntry.doctorId`, `Leave.replacesId` зэрэг. Эдгээр утгад DB FK integrity шууд шаардахгүй. `Service.doctorIds` нь `String[]`; Doctor-той FK relation биш. `InvoiceItem.serviceId`-д schema relation тодорхойлогдоогүй.

**Unique constraints:** Primary key-ээс гадна User phone/email, Session tokenHash, Doctor userId, Schedule(doctorId,weekday), Patient phone, Payment idempotencyKey, InventoryItem SKU, BookingContactSession tokenHash, Invoice number, InvoiceItem treatmentId, QueueEntry appointmentId, QueueEntry(date,number).

**Secondary index:** Session.userId; Leave(doctorId,date), Leave.replacesId; Service(category,active); Appointment(doctorId,date), (patientId,date), (date,status); Treatment(patientId,date); Payment(date,voidedAt), (paymentMethodId,date); AuditLog.createdAt; PasswordReset(userId,expiresAt); PatientNote(patientId,createdAt); PatientTransfer(patientId,targetDoctorId), (sourceDoctorId,createdAt); NurseShift.date; BookingContactSession.expiresAt; Invoice(patientId,status), dueDate; QueueEntry(date,status); CashSession(receptionistId,closedAt); RefundRequest(paymentId,status).

### Data integrity-ийн хязгаар

- Invoice, RefundRequest, QueueEntry болон Leave-ийн зарим төлөв `String`; enum биш.
- Мөнгөн дүн голчлон `Int`; Prisma schema дээр amount > 0, quantity >= 0, discount <= total гэх мэт DB `CHECK` constraint байхгүй.
- Date/time олон талбарт `String`; DB түвшинд зөв calendar/time format батлахгүй.
- CashSession нэг cashier-д нэг нээлттэй session л байх unique partial constraint schema-д алга; аппын lock/logic ашиглана.
- Service.doctorIds, actor ID, зарим attribution ID нь relation/FK биш. Referential integrity application layer-д үлдэнэ.
- Schema өөрөө audit trail-ийн log-г засварлах/устгахыг DB түвшинд хориглосон эсэхийг тогтоогоогүй.

## Mermaid ER diagram

Доорх нь schema-д зарласан relation-ийн outline; plain scalar ID-г FK мэтээр зураагүй.

```mermaid
erDiagram
  User ||--o| Doctor : userId
  User ||--o{ Session : userId
  User ||--o{ PasswordReset : userId
  User ||--o{ PatientNote : authorId
  Doctor ||--o{ Schedule : doctorId
  Doctor ||--o{ Leave : doctorId
  Doctor ||--o{ Appointment : doctorId
  Doctor ||--o{ Treatment : doctorId
  Doctor ||--o{ PatientTransfer : sourceDoctorId
  Doctor ||--o{ PatientTransfer : targetDoctorId
  Patient ||--o{ Appointment : patientId
  Patient ||--o{ Treatment : patientId
  Patient ||--o{ Payment : patientId
  Patient ||--o{ Invoice : patientId
  Patient ||--o{ QueueEntry : patientId
  Patient ||--o{ Document : patientId
  Patient ||--o{ PatientNote : patientId
  Patient ||--o{ PatientTransfer : patientId
  Service ||--o{ Appointment : serviceId
  Service ||--o{ Treatment : serviceId
  BookingContactSession o|--o{ Appointment : bookingContactId
  Appointment o|--o{ Appointment : repeatOfId
  Appointment o|--o{ Treatment : appointmentId
  Appointment o|--o{ Payment : appointmentId
  Appointment o|--o{ Invoice : appointmentId
  Appointment o|--o| QueueEntry : appointmentId
  Treatment o|--o| InvoiceItem : treatmentId
  Invoice ||--o{ InvoiceItem : invoiceId
  Invoice o|--o{ Payment : invoiceId
  PaymentMethodOption o|--o{ Payment : paymentMethodId
  CashSession o|--o{ Payment : cashSessionId
  CashSession ||--o{ CashWithdrawal : cashSessionId
  Payment ||--o{ RefundRequest : paymentId
  InventoryItem ||--o{ StockMovement : itemId

  RateLimit {
    string key PK
  }
  Expense {
    string id PK
    int amount
  }
  Setting {
    string key PK
  }
  AuditLog {
    string id PK
  }
  NurseShift {
    string id PK
  }
```

ER model definitions болон relation source: `prisma/schema.prisma:38-471`.

## Санхүүгийн формула ба workflow

| Тооцоолол                       | Кодын formula, source fields                                                          | Кодын байрлал                                               | Аудит                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Invoice gross total             | `Σ(quantity × unitPrice)`                                                             | `lib/reception.ts:219-248`                                  | `discount`-ийг хасаагүй                                                                                       |
| Invoice paid                    | Тухайн invoice-ийн `voidedAt = null` төлбөрүүдийн нийлбэр                             | `lib/reception-domain.ts:39-52`                             | Ledger sum                                                                                                    |
| Invoice balance                 | `max(total − paid, 0)`                                                                | `lib/reception-domain.ts:39-52`                             | Илүү төлбөрийг сөрөг balance болгохгүй                                                                        |
| Invoice credit                  | `max(paid − total, 0)`                                                                | `lib/reception-domain.ts:39-52`                             | Гэхдээ overpayment collect логик серверт хориглох ёстой                                                       |
| Cash expected                   | `openingCash + non-voided CASH payments − withdrawals`                                | `lib/reception-domain.ts:54-64`                             | CASH method-оор л кассын дүн                                                                                  |
| Cash discrepancy                | `actualCash − expectedCash`                                                           | `lib/reception.ts:373-418`                                  | Зөрүү тайлбар шаардах flow байна                                                                              |
| Collection allocations          | 1–12 эерэг дүн; `Σ allocations = requested amount`; idempotency UUID                  | `lib/reception-domain.ts:65-84`; `lib/reception.ts:253-356` | Transaction + cash/invoice/payment-method lock                                                                |
| General report revenue          | Сонгосон хугацааны `voidedAt = null` Payment amount-ийн нийлбэр                       | `lib/reports.ts:8-59`                                       | Payment-ийн огноогоор                                                                                         |
| General report expense          | Сонгосон хугацааны Expense amount-ийн нийлбэр                                         | `lib/reports.ts:8-59,61-74`                                 | Expense огноогоор                                                                                             |
| General report charges          | Treatment amount нийлбэр                                                              | `lib/reports.ts:8-59`                                       | Эмчилгээний огноо/бүртгэлийн query                                                                            |
| Net                             | `revenue − expense`                                                                   | `lib/reports.ts:56-59,140-144`                              | Эмчийн share/commission formula биш                                                                           |
| General balance                 | `charges − revenue`                                                                   | `lib/reports.ts:56-59,140-144`                              | Invoice receivable-тай ижил үзүүлэлт биш                                                                      |
| Monthly                         | Payment/Expense date-г `YYYY-MM` бүлэглэх                                             | `lib/reports.ts:61-74`                                      | Жилийн тусгай commission тооцоо олдоогүй                                                                      |
| Service-filtered revenue        | Payment нь appointment-той бөгөөд appointment-ийн `serviceId` таарсан тохиолдолд орно | `lib/reports.ts:8-31,108-120`                               | Invoice-тэй ч appointment/service relation-гүй төлбөр тухайн service-д хамаарахгүй; expense шүүлтэд хасагдана |
| Reception dashboard billed      | Түүхэн invoice item/treatment дүн + хугацаанд finalize хийсэн invoice total           | `lib/reception.ts:752-780,797-805`                          | Historical болон finalize date өөр time basis                                                                 |
| Reception dashboard outstanding | Бүх FINALIZED invoice-ийн current balance                                             | `lib/reception.ts:879-900`                                  | Тайлангийн period-д хязгаарлагдахгүй                                                                          |
| Refund requested total          | `createdAt` хугацаанд үүссэн RefundRequest amount                                     | `lib/reception.ts:769-779,900`                              | Status filter алга; requested/rejected/өөр төлөв хольж болзошгүй                                              |

**Олдоогүй тооцоо:** Эмчийн хувь/commission тооцох schema field эсвэл formula энэ static audit-д олдоогүй. Жилийн тайлан нь report period/month grouping-ээс бүрдэх боломжтой боловч цэвэр жилийн ашиг/commission тусгай formula гэж батлаагүй.

## Санхүүгийн эрсдэлийн жагсаалт

1. **HIGH — discount үл хэрэгжсэн:** `Invoice.discount` schema-д бий боловч finalize `total`-оос хасдаггүй. Хөнгөлөлттэй invoice дүн зөрөх эрсдэл. `schema.prisma:385-403`; `lib/reception.ts:219-248`.
2. **MEDIUM — allocation retry sorting:** retry-гийн Payment idempotency key lexicographic sort нь 11–12 мөрийн `:10` болон `:2` дарааллыг сольж, request array order-той зөрүүлж болзошгүй. `lib/reception.ts:258-276`.
3. **MEDIUM — dashboard definitions өөр суурьтай:** outstanding all-time, collected period, refund status-гүй; өөр тайлангийн `charges − revenue` finalized invoice receivable биш. `lib/reception.ts:752-780,879-900`; `lib/reports.ts:56-59`.
4. **MEDIUM — DB financial constraints дутуу:** amount, quantity, discount checks нь schema түвшинд байхгүй. App validation нь raw DB write/өөр интеграцад ижил баталгаа өгөхгүй.
5. **LOW–MEDIUM — нэг нээлттэй cash session app-level:** locks normal flow-г зохицуулдаг ч unique DB constraint алга. `lib/reception.ts:253-257,358-418`; `schema.prisma:436-449`.
6. **LOW–MEDIUM — external reference duplicate хамгаалалт app-level:** transaction lock/query ашигладаг; external reference unique constraint schema-д алга. `lib/reception.ts:317-326`.
7. **Refund хүсэлт бол төлбөр биш:** RefundRequest нь хүсэлт/approval төлөв; бодит cash/card/payment gateway outflow хийдэг код гэж үзэж болохгүй. `schema.prisma:461-471`; `lib/reception.ts:421-443`.

## Тест ба database runtime limit

- Prisma validation/generate, migration status, database constraints, backup/restore шалгаагүй.
- Payment/cash workflows-ийн test scripts repository-д байна; энэ аудитад ажиллуулаагүй.
- Actual PostgreSQL concurrency, transaction rollback, production migration state **баталгаажаагүй**. Test configuration-ийн local `_test` шаардлага: `playwright.config.ts:4-14`.
