-- Seller / warehouse boot roles for the RBAC matrix in src/lib/permissions.ts.
-- Additive + idempotent: inserts the two new Role rows on existing installs
-- (fresh installs seed every BOOT_ROLES row in the wizard). Existing rows are
-- left untouched so an operator-renamed label survives redeploys; deleting a
-- row brings it back on the next deploy, same contract as the spec presets.
DO $$
BEGIN
    IF to_regclass('"Role"') IS NULL THEN
        RAISE NOTICE 'Role table does not exist yet; skipping seller/warehouse roles.';
        RETURN;
    END IF;
    INSERT INTO "Role" (id, "labelKey", rank, "isSystem")
    VALUES
        ('seller', 'adminUsers.role_seller', 70, true),
        ('warehouse', 'adminUsers.role_warehouse', 50, true)
    ON CONFLICT (id) DO NOTHING;
END $$;
