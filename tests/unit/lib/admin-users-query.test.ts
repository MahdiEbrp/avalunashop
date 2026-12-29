import {
   parseUsersQuery,
   scopedUsersWhere,
   sellerScopeWhere,
   userSearchWhere,
   usersPageUrl,
} from '@/lib/admin/users'

test('parses and normalizes combined users filters', () => {
   expect(parseUsersQuery({ q: ' ali ', type: 'customer', page: '2' })).toEqual(
      { q: 'ali', type: 'customer', page: 2 }
   )
   expect(parseUsersQuery({ q: ' ', type: 'invalid', page: '0' })).toEqual({
      q: undefined,
      type: undefined,
      page: 1,
   })
   expect(parseUsersQuery({ type: 'owner', page: 'broken' }).page).toBe(1)
   expect(parseUsersQuery({ q: 'a'.repeat(200) }).q).toHaveLength(100)
   expect(userSearchWhere()).toEqual({})
   expect(userSearchWhere('ali')).toEqual({
      OR: [
         { name: { contains: 'ali', mode: 'insensitive' } },
         { email: { contains: 'ali', mode: 'insensitive' } },
         { phone: { contains: 'ali', mode: 'insensitive' } },
         { username: { contains: 'ali', mode: 'insensitive' } },
      ],
   })
   expect(usersPageUrl({ q: 'ali', type: '', page: '1' }, 2)).toBe(
      '/admin/users?q=ali&page=2'
   )
})

test('seller scope hides site-level accounts from stats and exports', () => {
   const seller = { id: 'seller-1', roles: ['seller'] }
   expect(sellerScopeWhere(seller)).toEqual({
      OR: [
         { id: 'seller-1' },
         {
            roles: {
               none: { roleId: { in: ['owner', 'admin', 'seller'] } },
            },
         },
      ],
   })
   expect(scopedUsersWhere({ isBanned: true }, seller)).toEqual({
      AND: [{ isBanned: true }, sellerScopeWhere(seller)],
   })

   /* Owner and non-seller staff are not narrowed. */
   expect(sellerScopeWhere({ id: 'o1', roles: ['owner'] })).toEqual({})
   expect(
      scopedUsersWhere({ isBanned: true }, { id: 'o1', roles: ['owner'] })
   ).toEqual({
      isBanned: true,
   })
   expect(sellerScopeWhere({ id: 's1', roles: ['support'] })).toEqual({})
})
