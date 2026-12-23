import {describe, expect, it} from 'vitest'

import {markWholeTypeList} from './count'

const mark = Symbol.for('sanity.structureBuilder.defaultDocumentTypeChild')
const read = (child: object): unknown => Reflect.get(child, mark)

describe('markWholeTypeList', () => {
  it('marks an unfiltered list with its type, so showCount() can count it', () => {
    const child = markWholeTypeList(() => null, 'collection', undefined)
    expect(read(child)).toBe('collection')
  })

  it('leaves a filtered list unmarked, since the count would cover the whole type', () => {
    const child = markWholeTypeList(() => null, 'product', '_type == $type && active')
    expect(read(child)).toBeUndefined()
  })
})
