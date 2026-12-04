BEGIN;
-- General (service-less) appointments: duration is stored in startTime/endTime.
-- Existing rows keep their serviceId; nothing is rewritten.
ALTER TABLE "Appointment" ALTER COLUMN "serviceId" DROP NOT NULL;

-- Admin-entered service durations. Existing services whose duration differs
-- from the old default (30) were clearly set by someone; 30-minute rows are
-- flagged "not configured" so an admin can confirm them. No values change.
ALTER TABLE "Service" ADD COLUMN "durationConfigured" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Service" SET "durationConfigured" = true WHERE "duration" <> 30;

-- Default length of a general appointment (minutes), editable by admin.
INSERT INTO "Setting" ("key", "value") VALUES ('generalAppointmentMinutes', '30')
ON CONFLICT ("key") DO NOTHING;
COMMIT;
