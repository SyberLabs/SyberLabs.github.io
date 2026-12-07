-- migrations/0005_retire_board_and_changes.sql
-- Mission Control (/admin/board) and What changed (/admin/changes) were cut on December 7, 2026 (SIMPLIFY.md), so
-- their three keys go. role_admin's grants are held by a trigger (admin holds every key), which is dropped for the
-- delete and made again. The change_entries table and its rows stay. No people, emails or provider ids.
DROP TRIGGER role_perms_admin_keeps_all;
DELETE FROM role_permissions WHERE permission_key IN ('site:changes.read', 'site:changes.write', 'site:board.read');
DELETE FROM permissions WHERE key IN ('site:changes.read', 'site:changes.write', 'site:board.read');
CREATE TRIGGER role_perms_admin_keeps_all BEFORE DELETE ON role_permissions
  WHEN OLD.role_id = 'role_admin'
  BEGIN SELECT RAISE(ABORT, 'admin holds every key'); END;
