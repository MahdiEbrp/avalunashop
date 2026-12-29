import {
   BOOT_ROLES,
   ROLE_MATRIX,
   ROLE_RANK,
   SECTIONS,
   SYSTEM_ROLE_IDS,
   canAssignRoles,
   canManageStaffTarget,
   effectiveLevel,
   hasPermission,
   highestRank,
   satisfies,
   visibleSections,
} from '@/lib/permissions'

/**
 * The permission matrix is the only thing between a signed-in administrator and
 * a section they were not hired to touch. What is asserted here is therefore the
 * shape of the deny, not the shape of the allow: an unknown role, an empty list
 * and an unmapped section must all answer `false`, because the failure mode of a
 * permission system is not "said no when it should have said yes" but the
 * reverse.
 */

/**
 * Locale-aware sort for role ids.
 *
 * `toSorted()` alone is rejected by `sonarjs/no-alphabetical-sort` because the
 * default comparator is implementation-defined; role ids are ASCII so the order
 * is the same, but the explicit comparator is what makes that a fact rather than
 * an assumption.
 */
const sortIds = (ids: readonly string[]): string[] =>
   ids.toSorted((a, b) => a.localeCompare(b))

describe('section list', () => {
   it('matches the admin API directories it guards', () => {
      /* Pinned as a literal so a route directory added without a matching
         section fails here rather than being silently ungrantable. */
      expect([...SECTIONS]).toEqual([
         'orders',
         'payments',
         'codes',
         'products',
         'categories',
         'brands',
         'attributes',
         'attribute-groups',
         'banners',
         'stories',
         'blogs',
         'contact-inquiries',
         'users',
         'shipping-methods',
         'tax-rates',
         'payment-providers',
         'settings',
         /* The support desk, matching `src/app/api/admin/tickets/`. */
         'tickets',
         'media',
         'inventory',
         'seo',
      ])
   })

   it('has no duplicates', () => {
      expect(new Set(SECTIONS).size).toBe(SECTIONS.length)
   })
})

describe('satisfies', () => {
   it('lets write read and write, but not delete', () => {
      expect(satisfies('write', 'read')).toBe(true)
      expect(satisfies('write', 'write')).toBe(true)
      expect(satisfies('write', 'delete')).toBe(false)
   })

   it('lets delete read, write, and delete', () => {
      expect(satisfies('delete', 'read')).toBe(true)
      expect(satisfies('delete', 'write')).toBe(true)
      expect(satisfies('delete', 'delete')).toBe(true)
   })

   it('does not let read write or delete', () => {
      expect(satisfies('read', 'write')).toBe(false)
      expect(satisfies('read', 'delete')).toBe(false)
      expect(satisfies('read', 'read')).toBe(true)
   })
})

describe('effectiveLevel', () => {
   it('answers null for no roles', () => {
      expect(effectiveLevel([], 'orders')).toBeNull()
   })

   it('answers null for an unknown role', () => {
      /* This is the guarantee that a `Role` row cannot grant access: an id that
         is not in the matrix contributes nothing, however it got there. */
      expect(effectiveLevel(['superuser'], 'settings')).toBeNull()
      expect(effectiveLevel([''], 'orders')).toBeNull()
   })

   it('answers null for a section the role does not have', () => {
      expect(effectiveLevel(['catalog'], 'orders')).toBeNull()
   })

   it('combines several roles by taking the strongest grant', () => {
      expect(effectiveLevel(['catalog'], 'products')).toBe('write')
      expect(effectiveLevel(['support'], 'orders')).toBe('read')
      expect(effectiveLevel(['support', 'sales'], 'orders')).toBe('write')
   })

   it('returns write early without looking at the rest', () => {
      expect(effectiveLevel(['catalog', 'support'], 'products')).toBe('write')
   })
})

describe('hasPermission', () => {
   it('denies by default', () => {
      expect(hasPermission([], 'settings', 'read')).toBe(false)
      expect(hasPermission(['nonsense'], 'settings', 'read')).toBe(false)
   })

   it('lets the owner do everything', () => {
      for (const section of SECTIONS) {
         expect(hasPermission(['owner'], section, 'write')).toBe(true)
      }
   })

   it('keeps settings away from a plain administrator', () => {
      expect(hasPermission(['admin'], 'settings', 'read')).toBe(false)
      expect(hasPermission(['admin'], 'settings', 'write')).toBe(false)
      // ... but everything else is theirs, except the owner-only media delete.
      expect(hasPermission(['admin'], 'products', 'write')).toBe(true)
      expect(hasPermission(['admin'], 'users', 'write')).toBe(true)
      expect(hasPermission(['admin'], 'media', 'write')).toBe(true)
      expect(hasPermission(['admin'], 'media', 'delete')).toBe(false)
   })

   it('keeps orders away from catalogue staff', () => {
      expect(hasPermission(['catalog'], 'orders', 'read')).toBe(false)
      expect(hasPermission(['catalog'], 'products', 'write')).toBe(true)
   })

   it('allows catalogue staff to manage media but reserves deletion for the owner', () => {
      expect(hasPermission(['catalog'], 'media', 'read')).toBe(true)
      expect(hasPermission(['catalog'], 'media', 'write')).toBe(true)
      expect(hasPermission(['catalog'], 'media', 'delete')).toBe(false)
      expect(hasPermission(['owner'], 'media', 'delete')).toBe(true)
   })

   it('makes support read-only', () => {
      expect(hasPermission(['support'], 'orders', 'read')).toBe(true)
      expect(hasPermission(['support'], 'orders', 'write')).toBe(false)
      expect(hasPermission(['support'], 'users', 'read')).toBe(true)
      expect(hasPermission(['support'], 'users', 'write')).toBe(false)
      expect(hasPermission(['support'], 'contact-inquiries', 'write')).toBe(
         true
      )
   })

   it('gives sales nothing outside its three sections', () => {
      expect(hasPermission(['sales'], 'orders', 'write')).toBe(true)
      expect(hasPermission(['sales'], 'codes', 'write')).toBe(true)
      expect(hasPermission(['sales'], 'products', 'read')).toBe(false)
      expect(hasPermission(['sales'], 'users', 'read')).toBe(false)
   })
})

describe('visibleSections', () => {
   it('is empty for no roles', () => {
      expect(visibleSections([])).toEqual([])
   })

   it('follows SECTIONS order, not role order', () => {
      const sections = visibleSections(['catalog'])
      expect(sections).toEqual([
         'products',
         'categories',
         'brands',
         'attributes',
         'attribute-groups',
         'stories',
         'media',
         'inventory',
         'seo',
      ])
   })

   it('unions several roles without duplicates', () => {
      const sections = visibleSections(['catalog', 'sales'])
      expect(new Set(sections).size).toBe(sections.length)
      expect(sections).toContain('orders')
      expect(sections).toContain('products')
   })

   it('covers every section for the owner', () => {
      expect(visibleSections(['owner'])).toEqual([...SECTIONS])
   })
})

describe('rank', () => {
   it('has a rank for every role in the matrix and no others', () => {
      expect(sortIds(Object.keys(ROLE_RANK))).toEqual(sortIds(SYSTEM_ROLE_IDS))
   })

   it('seeds every boot role with the same rank and a matching label key', () => {
      expect(sortIds(BOOT_ROLES.map((role) => role.id))).toEqual(
         sortIds(SYSTEM_ROLE_IDS)
      )
      for (const role of BOOT_ROLES) {
         expect(role.rank).toBe(ROLE_RANK[role.id])
         expect(role.labelKey).toBe(`adminUsers.role_${role.id}`)
      }
   })

   it('ranks owner above everyone and support below everyone', () => {
      const ranks = SYSTEM_ROLE_IDS.map((role) => ROLE_RANK[role])
      expect(ROLE_RANK.owner).toBe(Math.max(...ranks))
      expect(ROLE_RANK.support).toBe(Math.min(...ranks))
   })

   it('takes the highest rank held, so a small role cannot hide a large one', () => {
      expect(highestRank(['support'])).toBe(40)
      expect(highestRank(['support', 'owner'])).toBe(100)
      expect(highestRank([])).toBe(0)
      expect(highestRank(['unknown'])).toBe(0)
   })
})

describe('matrix completeness', () => {
   it('gives the owner every section and reserves media deletion to the owner', () => {
      for (const section of SECTIONS) {
         expect(ROLE_MATRIX.owner?.[section]).toBe(
            section === 'media' ? 'delete' : 'write'
         )
      }
   })

   it('never grants an unknown level', () => {
      for (const [roleId, grants] of Object.entries(ROLE_MATRIX)) {
         for (const [section, level] of Object.entries(grants)) {
            expect(SECTIONS, `${roleId}.${section}`).toContain(section)
            expect(
               ['read', 'write', 'delete'],
               `${roleId}.${section}`
            ).toContain(level)
         }
      }
   })

   it('lists exactly the boot roles the migration seeds', () => {
      /* The seed in prisma/sql (merge migration) inserts these five ids. A
         mismatch means a role is grantable in code but absent from the panel,
         or shown in the panel while granting nothing. */
      expect(sortIds(SYSTEM_ROLE_IDS)).toEqual([
         'admin',
         'catalog',
         'owner',
         'sales',
         'seller',
         'support',
         'warehouse',
      ])
   })
})

describe('seller / warehouse RBAC', () => {
   it('gives the seller the whole shop but no sensitive site sections', () => {
      for (const section of SECTIONS) {
         const sensitive = ['settings', 'payment-providers', 'tax-rates']
         expect(hasPermission(['seller'], section, 'read')).toBe(
            !sensitive.includes(section)
         )
      }
      expect(hasPermission(['seller'], 'users', 'write')).toBe(true)
      expect(hasPermission(['seller'], 'media', 'delete')).toBe(false)
   })

   it('lets a seller assign only non-sensitive staff roles', () => {
      expect(canAssignRoles(['seller'], ['catalog', 'warehouse'])).toBe(true)
      expect(canAssignRoles(['seller'], ['sales', 'support'])).toBe(true)
      expect(canAssignRoles(['seller'], ['seller'])).toBe(false)
      expect(canAssignRoles(['seller'], ['admin'])).toBe(false)
      expect(canAssignRoles(['seller'], ['owner'])).toBe(false)
      expect(canAssignRoles(['catalog'], ['support'])).toBe(false)
      expect(canAssignRoles(['owner'], ['seller'])).toBe(true)
   })

   it('keeps site-level accounts out of a seller’s reach', () => {
      expect(canManageStaffTarget(['seller'], [])).toBe(true)
      expect(canManageStaffTarget(['seller'], ['warehouse'])).toBe(true)
      expect(canManageStaffTarget(['seller'], ['seller'])).toBe(false)
      expect(canManageStaffTarget(['seller'], ['admin'])).toBe(false)
      expect(canManageStaffTarget(['seller'], ['owner'])).toBe(false)
      expect(canManageStaffTarget(['admin'], ['seller'])).toBe(true)
      expect(canManageStaffTarget(['admin'], ['owner'])).toBe(false)
   })

   it('limits the warehouse keeper to stock', () => {
      expect(hasPermission(['warehouse'], 'inventory', 'write')).toBe(true)
      expect(hasPermission(['warehouse'], 'products', 'read')).toBe(true)
      expect(hasPermission(['warehouse'], 'products', 'write')).toBe(false)
      expect(hasPermission(['warehouse'], 'users', 'read')).toBe(false)
      expect(hasPermission(['warehouse'], 'settings', 'read')).toBe(false)
   })
})
