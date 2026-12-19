interface MediaReferenceTransaction {
   product: {
      findMany(args: {
         where: unknown
         select: unknown
      }): Promise<{ id: string; images: string[] }[]>
      update(args: { where: unknown; data: unknown }): Promise<unknown>
   }
   productVariant: {
      updateMany(args: {
         where: unknown
         data: unknown
      }): Promise<{ count: number }>
   }
   category: {
      updateMany(args: {
         where: unknown
         data: unknown
      }): Promise<{ count: number }>
   }
   brand: {
      updateMany(args: {
         where: unknown
         data: unknown
      }): Promise<{ count: number }>
   }
   banner: {
      updateMany(args: {
         where: unknown
         data: unknown
      }): Promise<{ count: number }>
   }
   blog: {
      updateMany(args: {
         where: unknown
         data: unknown
      }): Promise<{ count: number }>
   }
   appSetting: {
      findMany(args: {
         where: unknown
         select: unknown
      }): Promise<{ key: string; value: string | null }[]>
      update(args: { where: unknown; data: unknown }): Promise<unknown>
   }
}

function replaceUrl(value: string | null, oldUrl: string, newUrl: string) {
   return value?.split(oldUrl).join(newUrl) ?? value
}

/** Update all URL-backed media references in the same transaction as the asset. */
export async function replaceMediaUrlReferences(
   tx: unknown,
   oldUrl: string,
   newUrl: string
) {
   const db = tx as MediaReferenceTransaction
   const products = await db.product.findMany({
      where: { images: { has: oldUrl } },
      select: { id: true, images: true },
   })
   for (const product of products) {
      await db.product.update({
         where: { id: product.id },
         data: {
            images: product.images.map((url) =>
               replaceUrl(url, oldUrl, newUrl)
            ),
         },
      })
   }

   const variants = await db.productVariant.updateMany({
      where: { image: oldUrl },
      data: { image: newUrl },
   })
   const categories = await db.category.updateMany({
      where: { image: oldUrl },
      data: { image: newUrl },
   })
   const brands = await db.brand.updateMany({
      where: { logo: oldUrl },
      data: { logo: newUrl },
   })
   const bannerImages = await db.banner.updateMany({
      where: { image: oldUrl },
      data: { image: newUrl },
   })
   const bannerMobileImages = await db.banner.updateMany({
      where: { mobileImage: oldUrl },
      data: { mobileImage: newUrl },
   })
   const blogs = await db.blog.updateMany({
      where: { image: oldUrl },
      data: { image: newUrl },
   })
   const settings = await db.appSetting.findMany({
      where: { value: { contains: oldUrl } },
      select: { key: true, value: true },
   })
   for (const setting of settings) {
      if (!setting.value) continue
      await db.appSetting.update({
         where: { key: setting.key },
         data: { value: replaceUrl(setting.value, oldUrl, newUrl) },
      })
   }

   return {
      products: products.length,
      variants: variants.count,
      categories: categories.count,
      brands: brands.count,
      banners: bannerImages.count + bannerMobileImages.count,
      blogs: blogs.count,
      settings: settings.length,
   }
}
