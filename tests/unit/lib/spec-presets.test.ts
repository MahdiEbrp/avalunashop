import { buildSpecGroups } from '@/lib/attributes'
import {
   SPEC_PRESETS,
   missingSpecPresets,
   specPresetCreateBody,
   specPresetForDefinition,
} from '@/lib/spec-presets'

describe('spec preset catalog', () => {
   it('covers the requested sock specs with unique keys and names', () => {
      const names = SPEC_PRESETS.map((preset) => preset.name)
      for (const required of [
         'جنس',
         'روش شستشو',
         'ضخامت',
         'نوع ساق',
         'مناسب فصل',
         'سایز پا',
         'کشور مبدأ',
         'اصالت و گارانتی',
      ]) {
         expect(names).toContain(required)
      }
      expect(new Set(SPEC_PRESETS.map((preset) => preset.key)).size).toBe(
         SPEC_PRESETS.length
      )
      expect(new Set(names).size).toBe(names.length)
      for (const preset of SPEC_PRESETS) {
         expect(preset.key).toMatch(/^[a-z0-9_]{2,60}$/)
         if (preset.type.endsWith('_SELECT')) {
            expect(preset.options?.length).toBeGreaterThan(1)
            expect(new Set(preset.options).size).toBe(preset.options?.length)
         }
      }
   })

   it('matches existing definitions by key or by hand-made name', () => {
      expect(
         specPresetForDefinition({ key: 'material', name: 'هر نامی' })?.key
      ).toBe('material')
      expect(specPresetForDefinition({ name: 'جنس' })?.key).toBe('material')
      expect(
         specPresetForDefinition({ key: 'weight', name: 'وزن' })
      ).toBeUndefined()
   })

   it('offers only the presets not yet present', () => {
      const missing = missingSpecPresets([
         { key: 'material', name: 'جنس' },
         { name: 'روش شستشو' },
         { key: 'weight', name: 'وزن' },
      ])
      expect(missing.map((preset) => preset.key)).not.toContain('material')
      expect(missing.map((preset) => preset.key)).not.toContain('washing')
      expect(missing).toHaveLength(SPEC_PRESETS.length - 2)
      expect(
         missingSpecPresets(
            SPEC_PRESETS.map((preset) => ({
               key: preset.key,
               name: preset.name,
            }))
         )
      ).toEqual([])
   })

   it('creates global, optional, PDP-visible definitions', () => {
      const material = SPEC_PRESETS[0]
      const body = specPresetCreateBody(material, 'group-1')
      expect(body).toMatchObject({
         name: 'جنس',
         key: 'material',
         type: 'MULTI_SELECT',
         isGlobal: true,
         isRequired: false,
         showOnProductPage: true,
         groupId: 'group-1',
         categoryIds: [],
      })
      expect(body.options).toContainEqual({ label: 'پنبه', value: 'پنبه' })

      const pack = SPEC_PRESETS[9]
      expect(specPresetCreateBody(pack, null)).toMatchObject({
         type: 'NUMBER',
         unit: 'جفت',
         groupId: null,
      })
   })
})

const row = (key: string, name: string, valueText: string) => ({
   valueText,
   valueNumber: null,
   valueBoolean: null,
   valueDate: null,
   option: null,
   definition: {
      key,
      name,
      unit: null,
      type: 'TEXT',
      showOnProductPage: true,
      group: { id: 'g1', name: 'مشخصات کلی', sortOrder: 0 },
   },
})

describe('PDP spec groups with presets', () => {
   it('orders filled presets in catalog order and carries their keys', () => {
      const groups = buildSpecGroups([
         row('authenticity', 'اصالت و گارانتی', 'اصل'),
         row('washing', 'روش شستشو', 'آب سرد'),
         row('material', 'جنس', 'پنبه'),
         row('custom', 'ویژگی دستی', 'مقدار'),
      ])
      expect(groups[0].rows.map((entry) => entry.key)).toEqual([
         'material',
         'washing',
         'authenticity',
         'custom',
      ])
   })

   it('shows filled specs only — blank values produce no row', () => {
      const groups = buildSpecGroups([
         row('material', 'جنس', 'پنبه'),
         row('season', 'مناسب فصل', ''),
      ])
      expect(groups.flatMap((group) => group.rows)).toEqual([
         { label: 'جنس', value: 'پنبه', key: 'material' },
      ])
   })
})
