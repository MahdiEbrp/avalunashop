import { NotificationCenter } from '@/components/notifications/notification-center'
import { OrderTimeline } from '@/components/notifications/order-timeline'
import { render, screen } from '@testing-library/react'

describe('order timeline timezone + notifications loading', () => {
   it('renders Tehran time, not UTC', () => {
      render(
         <OrderTimeline
            events={[
               {
                  id: 'e1',
                  type: 'created',
                  actorLabel: 'مشتری',
                  note: null,
                  // 16:12 UTC = 19:42 Asia/Tehran
                  createdAt: '2026-12-27T16:12:00.000Z',
               },
            ]}
         />
      )
      expect(screen.getByText(/۱۹:۴۲/)).toBeTruthy()
   })

   it('shows skeleton instead of empty state while loading', () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => new Promise<never>(() => { /* pending */ }))
      )
      render(<NotificationCenter endpoint="/api/notifications" />)
      expect(screen.getByLabelText('در حال بارگذاری اعلان‌ها')).toBeTruthy()
      expect(screen.queryByText(/هنوز اعلانی ندارید/)).toBeNull()
      vi.unstubAllGlobals()
   })
})
