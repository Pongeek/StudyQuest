-- Make course storage private.
--
-- Migration 002 created the course-files bucket as public and let every role,
-- signed in or not, read and upload in it. The bucket holds course PDFs, past
-- exams and photos of answers. The app only touches it from API routes with the
-- service role key, which bypasses these policies, and PDFs are served through
-- /api/files/[fileId] after an ownership check. Nothing else needs access.
--
-- Safe to run more than once. Deletes no files and changes no file records.
-- To undo: UPDATE storage.buckets SET public = true WHERE id = 'course-files';

BEGIN;

UPDATE storage.buckets SET public = false WHERE id = 'course-files';
DROP POLICY IF EXISTS "Public read access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload" ON storage.objects;

COMMIT;
