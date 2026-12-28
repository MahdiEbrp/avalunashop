import type { Prisma } from '@/generated/prisma/client'

interface UserSensitiveOmit {
   otpHash: true
   otpExpiresAt: true
   otpAttempts: true
   emailUnsubscribeToken: true
   passwordHash: true
   customerPasswordHash: true
   passwordResetHash: true
   recoveryCodeHashes: true
}

export type ProductWithIncludes = Prisma.ProductGetPayload<{
   include: {
      brand: true
      categories: true
      variants: {
         select: {
            price: true
            discount: true
            stock: true
            isAvailable: true
            optionValues: {
               select: {
                  optionValue: {
                     select: {
                        value: true
                        colorCode: true
                        sortOrder: true
                        option: { select: { title: true; sortOrder: true } }
                     }
                  }
               }
            }
         }
      }
   }
}>

/* The product wizard's edit page hydrates from `productCatalogInclude`, so
   its form needs the catalog relations typed as well. Kept separate from
   `ProductWithIncludes` (the storefront card shape) on purpose: every other
   consumer queries a narrower payload and must not be forced to carry
   options/variants/attributeValues. */
export type ProductWizardData = Prisma.ProductGetPayload<{
   include: {
      brand: true
      categories: true
      options: { include: { values: true } }
      variants: {
         include: {
            optionValues: {
               include: { optionValue: { include: { option: true } } }
            }
         }
      }
      attributeValues: { include: { definition: true; option: true } }
   }
}>

export type UserWithIncludes = Prisma.UserGetPayload<{
   omit: UserSensitiveOmit
   include: {
      addresses: true
      orders: {
         include: {
            orderItems: {
               include: {
                  product: true
               }
            }
         }
      }
   }
}>

export type OrderWithIncludes = Prisma.OrderGetPayload<{
   include: {
      address: true
      discountCode: true
      /* Only the customer fields the order page renders. The full user row
         carries credential hashes, and its addresses/payments/orders
         relations are unbounded — none of that belongs in a page payload
         handed to a client component. */
      user: {
         select: {
            id: true
            name: true
            username: true
            phone: true
            email: true
         }
      }
      payments: {
         include: {
            provider: {
               select: {
                  id: true
                  title: true
               }
            }
         }
      }
      orderItems: {
         include: {
            product: {
               include: {
                  brand: true
                  categories: true
               }
            }
         }
      }
      refund: true
   }
}>

export type BannerWithIncludes = Prisma.BannerGetPayload<{
   include: {
      categories: true
   }
}>
