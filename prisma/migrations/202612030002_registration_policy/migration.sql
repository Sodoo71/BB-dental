BEGIN;
-- autoApproveDoctors (true/false) becomes autoApproveRegistrations:
--   none    = every registration waits for an admin
--   doctors = doctor registrations are approved automatically (old "true")
--   all     = every role is approved automatically
INSERT INTO "Setting" ("key", "value")
SELECT 'autoApproveRegistrations',
       CASE WHEN "value" = 'true' THEN 'doctors' ELSE 'none' END
FROM "Setting" WHERE "key" = 'autoApproveDoctors'
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Setting" ("key", "value") VALUES ('autoApproveRegistrations', 'none')
ON CONFLICT ("key") DO NOTHING;
DELETE FROM "Setting" WHERE "key" = 'autoApproveDoctors';
COMMIT;
