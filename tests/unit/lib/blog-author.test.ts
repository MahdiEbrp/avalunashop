import {
   ensureBlogAuthor,
   ensureBlogAuthorForActor,
} from '@/lib/admin/blog-author'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

/* The delegate mock stands in for the transaction client. */
const client = prismaMock as never

const identity = {
   email: ' Owner@Shop.ir ',
   name: ' مهدی ابراهیم‌پور ',
   phone: '09123456789',
}
const created = {
   id: 'author-1',
   name: 'مهدی ابراهیم‌پور',
   email: 'owner@shop.ir',
}

beforeEach(() => {
   vi.clearAllMocks()
})

describe('ensureBlogAuthor', () => {
   it('creates the author from the administrator identity, normalized', async () => {
      prismaMock.author.findUnique.mockResolvedValue(null)
      prismaMock.author.create.mockResolvedValue(created)

      await expect(ensureBlogAuthor(client, identity)).resolves.toEqual(created)
      expect(prismaMock.author.create).toHaveBeenCalledWith({
         data: {
            email: 'owner@shop.ir',
            name: 'مهدی ابراهیم‌پور',
            phone: '09123456789',
         },
         select: { id: true, name: true, email: true },
      })
   })

   it('is idempotent when the author already exists', async () => {
      prismaMock.author.findUnique.mockResolvedValue(created)

      await expect(ensureBlogAuthor(client, identity)).resolves.toEqual(created)
      expect(prismaMock.author.create).not.toHaveBeenCalled()
   })

   it('returns null without an email instead of inventing one', async () => {
      await expect(
         ensureBlogAuthor(client, { email: null, phone: '09123456789' })
      ).resolves.toBeNull()
      await expect(
         ensureBlogAuthor(client, { email: '  ' })
      ).resolves.toBeNull()
      expect(prismaMock.author.findUnique).not.toHaveBeenCalled()
      expect(prismaMock.author.create).not.toHaveBeenCalled()
   })

   it('omits a phone another author already holds', async () => {
      prismaMock.author.findUnique
         .mockResolvedValueOnce(null)
         .mockResolvedValueOnce({ id: 'author-2' })
      prismaMock.author.create.mockResolvedValue(created)

      await expect(ensureBlogAuthor(client, identity)).resolves.toEqual(created)
      expect(prismaMock.author.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ phone: null }),
         })
      )
   })

   it('returns the row a concurrent request created first', async () => {
      prismaMock.author.findUnique
         .mockResolvedValueOnce(null)
         .mockResolvedValueOnce(null)
         .mockResolvedValueOnce(created)
      prismaMock.author.create.mockRejectedValue({ code: 'P2002' })

      await expect(ensureBlogAuthor(client, identity)).resolves.toEqual(created)
      expect(prismaMock.author.create).toHaveBeenCalledTimes(1)
   })

   it('retries without the phone when it is claimed mid-insert', async () => {
      prismaMock.author.findUnique.mockResolvedValue(null)
      prismaMock.author.create
         .mockRejectedValueOnce({ code: 'P2002' })
         .mockResolvedValueOnce(created)

      await expect(ensureBlogAuthor(client, identity)).resolves.toEqual(created)
      expect(prismaMock.author.create).toHaveBeenLastCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ phone: null }),
         })
      )
   })

   it('does not swallow unrelated storage errors', async () => {
      prismaMock.author.findUnique.mockResolvedValue(null)
      prismaMock.author.create.mockRejectedValue(new Error('database down'))

      await expect(ensureBlogAuthor(client, identity)).rejects.toThrow(
         'database down'
      )
   })
})

describe('ensureBlogAuthorForActor', () => {
   it('maps the actor user record onto the author', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
         email: 'owner@shop.ir',
         name: 'مهدی ابراهیم‌پور',
         phone: '09123456789',
      })
      prismaMock.author.findUnique.mockResolvedValue(null)
      prismaMock.author.create.mockResolvedValue(created)

      await expect(ensureBlogAuthorForActor('owner-1')).resolves.toEqual(
         created
      )
      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
         where: { id: 'owner-1' },
         select: { email: true, name: true, phone: true },
      })
   })

   it('returns null for a vanished actor', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null)

      await expect(ensureBlogAuthorForActor('gone')).resolves.toBeNull()
      expect(prismaMock.author.create).not.toHaveBeenCalled()
   })
})
