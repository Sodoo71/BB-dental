# Backup ба сэргээлт

## 1. Provider-ийн автомат backup (заавал идэвхжүүл)

Supabase (PostgreSQL):

1. Dashboard → **Project Settings → Database → Backups**.
2. Pro болон түүнээс дээш багцад өдөр бүрийн автомат backup идэвхтэй байдаг. Хадгалах хугацааг шалгана уу (7+ хоног).
3. Хэрэв боломжтой бол **Point-in-Time Recovery (PITR)**-ийг идэвхжүүлнэ. Ингэснээр тодорхой минут руу буцааж сэргээж болно.
4. Free багцад автомат backup хязгаарлагдмал. Доорх `pg_dump` backup-ийг өдөр бүр заавал ажиллуулна.

Өөр provider (Neon, RDS, гэх мэт) ашиглавал мөн адил «automated backups / PITR» тохиргоог асааж, хадгалах хугацааг 7+ хоног болгоно.

## 2. Өдөр бүрийн `pg_dump` backup

`scripts/backup-db.sh` нь огноотой нэртэй, шахсан (`--format=custom`) dump үүсгэж, уншигдах эсэхийг шалгаад, `KEEP_DAYS` (анхдагч 30)-аас хуучныг устгана.

```bash
# DIRECT_URL (session/direct холболт) ашиглана; transaction pooler биш.
DIRECT_URL="postgresql://..." ./scripts/backup-db.sh /var/backups/bbdental
```

Өдөр бүр 03:00 цагт (cron, сервер эсвэл админы компьютер дээр):

```cron
0 3 * * * cd /opt/bbdental && DIRECT_URL="postgresql://..." KEEP_DAYS=30 ./scripts/backup-db.sh /var/backups/bbdental >> /var/log/bbdental-backup.log 2>&1
```

Санамж:
- Backup файлыг **өөр газар** (S3/R2 bucket, өөр сервер) давхар хадгална. Нэг дискэнд л хадгалбал хамгаалалт болохгүй.
- Файлд эмнэлгийн хувийн мэдээлэл байгаа. Хандалтыг хязгаарлаж, боломжтой бол шифрлэнэ (`age`, `gpg`).
- Cloudflare Workers дээр cron-оор `pg_dump` ажиллуулах боломжгүй. Тусдаа машин эсвэл GitHub Actions-ийн хуваарьтай workflow ашиглана.

## 3. Сэргээх алхмууд

1. **Үйлчилгээг түр зогсооно** (засварын горим), шинэ бичилт орохгүй байх.
2. Сэргээх backup-аа сонгоно: `pg_restore --list bbdental-<огноо>.dump | head`.
3. **Эхлээд тусдаа шинэ DB дээр туршина:**
   ```bash
   createdb bbdental_restore_test
   pg_restore --no-owner --no-acl --dbname=postgresql://.../bbdental_restore_test bbdental-<огноо>.dump
   ```
   Өвчтөн, захиалга, төлбөрийн тоог шалгана (`SELECT count(*) FROM "Patient";` гэх мэт).
4. Үндсэн DB-г сэргээх:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl \
     --dbname="$DIRECT_URL" bbdental-<огноо>.dump
   ```
5. Migration-ийн төлөв зөв эсэхийг шалгана: `npx prisma migrate status` (шаардлагатай бол `npm run db:migrate`).
6. Апп-аа асаагаад `GET /api/health` → `{"status":"ok"}` гэдгийг баталгаажуулж, admin-аар нэвтэрч сүүлийн захиалга, төлбөрийг шалгана.
7. Сэргээлтийн огноо, шалтгаан, хэн хийснийг бүртгэнэ.

Supabase PITR ашиглавал: Dashboard → **Database → Backups → Point in time** хэсгээс цагаа сонгоод сэргээнэ. Дараа нь 5–6-р алхмыг хийнэ.

## 4. Тогтмол шалгалт

- Сард нэг удаа 3-р алхмыг (тусдаа DB-д сэргээх) туршиж, backup ажиллаж байгааг баталгаажуулна.
- `ERP › Тохиргоо › Систем › JSON татах` нь мэдээллийн экспорт бөгөөд **бүрэн backup биш** (нууц үг, session, integration түлхүүр ордоггүй).
