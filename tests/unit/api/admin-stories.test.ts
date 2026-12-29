import {
   DELETE as storyDEL,
   GET as storyGET,
   PATCH as storyPATCH,
} from '@/app/api/admin/stories/[storyId]/route'
import { PATCH as storiesReorder } from '@/app/api/admin/stories/reorder/route'
import {
   GET as storiesGET,
   POST as storiesPOST,
} from '@/app/api/admin/stories/route'
import { revalidatePath } from 'next/cache'

import {
   ADMIN,
   call,
   get,
   json,
   prismaMock,
   silenceConsole,
   statusOf,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

const storyRow = {
   id: 's1',
   caption: 'کالکشن جدید',
   image: '/story.png',
   linkUrl: '/products',
   linkLabel: 'مشاهده',
   sortOrder: 1,
   isActive: true,
   startsAt: null,
   endsAt: null,
}

beforeEach(() => {
   silenceConsole()
})

describe('admin stories', () => {
   it('GET/POST require a session', async () => {
      await expect(statusOf(storiesGET(get()))).resolves.toBe(403)
      await expect(statusOf(storiesPOST(json({})))).resolves.toBe(403)
      await expect(
         statusOf(storyGET(get(), call({ storyId: 's1' })))
      ).resolves.toBe(403)
      await expect(
         statusOf(storyPATCH(json({}), call({ storyId: 's1' })))
      ).resolves.toBe(403)
      await expect(
         statusOf(storyDEL(get(), call({ storyId: 's1' })))
      ).resolves.toBe(403)
      await expect(statusOf(storiesReorder(json({ items: [] })))).resolves.toBe(
         403
      )
   })

   it('GET lists stories in ring order', async () => {
      prismaMock.story.findMany.mockResolvedValue([storyRow])

      const response = await storiesGET(get(ADMIN))

      await expect(response.json()).resolves.toEqual([storyRow])
      expect(prismaMock.story.findMany).toHaveBeenCalledWith({
         orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      })
   })

   it('POST creates, audits in the transaction and revalidates home', async () => {
      prismaMock.story.create.mockResolvedValue(storyRow)

      const response = await storiesPOST(
         json(
            {
               caption: 'کالکشن جدید',
               image: '/story.png',
               linkUrl: '/products',
               linkLabel: 'مشاهده',
               sortOrder: 1,
            },
            ADMIN
         )
      )

      expect(response.status).toBe(200)
      expect(prismaMock.story.create).toHaveBeenCalledWith({
         data: {
            caption: 'کالکشن جدید',
            image: '/story.png',
            linkUrl: '/products',
            linkLabel: 'مشاهده',
            sortOrder: 1,
         },
      })
      const audit = prismaMock.auditLog.create.mock.calls.at(-1)?.[0] as {
         data: Record<string, unknown>
      }
      expect(audit.data).toMatchObject({
         action: 'STORY_CREATE',
         entityType: 'Story',
         entityId: 's1',
      })
      expect(revalidatePath).toHaveBeenCalledWith('/')
   })

   it('POST rejects an invalid body, unsafe image and bad schedule', async () => {
      await expect(
         statusOf(storiesPOST(json({ caption: '', image: '' }, ADMIN)))
      ).resolves.toBe(400)
      await expect(
         statusOf(
            storiesPOST(
               json(
                  {
                     caption: 'x',
                     image: 'https://res.cloudinary.com/demo/image/upload/v1/x.svg',
                  },
                  ADMIN
               )
            )
         )
      ).resolves.toBe(400)
      await expect(
         statusOf(
            storiesPOST(
               json(
                  {
                     caption: 'x',
                     image: '/y.png',
                     startsAt: '2026-12-30T00:00:00Z',
                     endsAt: '2026-12-29T00:00:00Z',
                  },
                  ADMIN
               )
            )
         )
      ).resolves.toBe(400)
      expect(prismaMock.story.create).not.toHaveBeenCalled()
   })

   it('GET returns one story or 404', async () => {
      prismaMock.story.findUnique.mockResolvedValue(storyRow)
      await expect(
         statusOf(storyGET(get(ADMIN), call({ storyId: 's1' })))
      ).resolves.toBe(200)

      prismaMock.story.findUnique.mockResolvedValue(null)
      await expect(
         statusOf(storyGET(get(ADMIN), call({ storyId: 'nope' })))
      ).resolves.toBe(404)
   })

   it('PATCH updates, audits only the diff and revalidates home', async () => {
      prismaMock.story.findUnique.mockResolvedValue(storyRow)
      prismaMock.story.update.mockResolvedValue({
         ...storyRow,
         caption: 'عنوان تازه',
      })

      const response = await storyPATCH(
         json({ caption: 'عنوان تازه' }, ADMIN),
         call({ storyId: 's1' })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.story.update).toHaveBeenCalledWith({
         where: { id: 's1' },
         data: { caption: 'عنوان تازه' },
      })
      const audit = prismaMock.auditLog.create.mock.calls.at(-1)?.[0] as {
         data: { action: string; changes: unknown }
      }
      expect(audit.data.action).toBe('STORY_UPDATE')
      expect(JSON.stringify(audit.data.changes)).toContain('عنوان تازه')
      expect(revalidatePath).toHaveBeenCalledWith('/')
   })

   it('PATCH rejects an empty patch, a missing story and a merged bad window', async () => {
      await expect(
         statusOf(storyPATCH(json({}, ADMIN), call({ storyId: 's1' })))
      ).resolves.toBe(400)

      prismaMock.story.findUnique.mockResolvedValue(null)
      await expect(
         statusOf(
            storyPATCH(json({ caption: 'x' }, ADMIN), call({ storyId: 'nope' }))
         )
      ).resolves.toBe(404)

      prismaMock.story.findUnique.mockResolvedValue({
         ...storyRow,
         startsAt: new Date('2026-12-30T00:00:00Z'),
      })
      await expect(
         statusOf(
            storyPATCH(
               json({ endsAt: '2026-12-29T00:00:00Z' }, ADMIN),
               call({ storyId: 's1' })
            )
         )
      ).resolves.toBe(400)
      expect(prismaMock.story.update).not.toHaveBeenCalled()
   })

   it('DELETE deletes, audits the before row and revalidates home', async () => {
      prismaMock.story.findUnique.mockResolvedValue(storyRow)
      prismaMock.story.delete.mockResolvedValue(storyRow)

      const response = await storyDEL(get(ADMIN), call({ storyId: 's1' }))

      expect(response.status).toBe(200)
      expect(prismaMock.story.delete).toHaveBeenCalledWith({
         where: { id: 's1' },
      })
      const audit = prismaMock.auditLog.create.mock.calls.at(-1)?.[0] as {
         data: Record<string, unknown>
      }
      expect(audit.data).toMatchObject({
         action: 'STORY_DELETE',
         entityType: 'Story',
         entityId: 's1',
      })
      expect(revalidatePath).toHaveBeenCalledWith('/')

      prismaMock.story.findUnique.mockResolvedValue(null)
      await expect(
         statusOf(storyDEL(get(ADMIN), call({ storyId: 'x' })))
      ).resolves.toBe(404)
   })

   it('reorder persists the new order and audits moved stories', async () => {
      prismaMock.story.count.mockResolvedValue(2)
      prismaMock.story.findMany.mockResolvedValue([
         { id: 's1', sortOrder: 1 },
         { id: 's2', sortOrder: 2 },
      ])
      prismaMock.story.update.mockResolvedValue({})

      const response = await storiesReorder(
         json(
            {
               items: [
                  { id: 's2', sortOrder: 0 },
                  { id: 's1', sortOrder: 1 },
               ],
            },
            ADMIN
         )
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({ updated: 2 })
      /* Only s2 actually moved, so only it leaves an audit row. */
      expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1)
      expect(revalidatePath).toHaveBeenCalledWith('/')
   })

   it('reorder rejects duplicates and unknown stories', async () => {
      await expect(
         statusOf(
            storiesReorder(
               json(
                  {
                     items: [
                        { id: 's1', sortOrder: 0 },
                        { id: 's1', sortOrder: 1 },
                     ],
                  },
                  ADMIN
               )
            )
         )
      ).resolves.toBe(400)

      prismaMock.story.count.mockResolvedValue(0)
      await expect(
         statusOf(
            storiesReorder(
               json({ items: [{ id: 'nope', sortOrder: 0 }] }, ADMIN)
            )
         )
      ).resolves.toBe(404)
   })
})
