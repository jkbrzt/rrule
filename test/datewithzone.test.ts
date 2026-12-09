import { DateWithZone } from '../src/datewithzone'
import { set as setMockDate, reset as resetMockDate } from 'mockdate'
import { datetime, expectedDate } from './lib/utils'

describe('toString', () => {
  it('returns the date when no tzid is present', () => {
    const dt = new DateWithZone(datetime(2010, 10, 5, 11, 0, 0))
    expect(dt.toString()).toBe(':20101005T110000Z')

    const dt2 = new DateWithZone(datetime(2010, 10, 5, 11, 0, 0), 'UTC')
    expect(dt2.toString()).toBe(':20101005T110000Z')
  })

  it('returns the date with tzid when present', () => {
    const dt = new DateWithZone(datetime(2010, 10, 5, 11, 0, 0), 'Asia/Tokyo')
    expect(dt.toString()).toBe(';TZID=Asia/Tokyo:20101005T110000')
  })
})

it('returns the time of the date', () => {
  const d = datetime(2010, 10, 5, 11, 0, 0)
  const dt = new DateWithZone(d)
  expect(dt.getTime()).toBe(d.getTime())
})

it('rejects invalid dates', () => {
  expect(() => new DateWithZone(new Date(undefined))).toThrow(
    'Invalid date passed to DateWithZone'
  )
})

describe('rezonedDate', () => {
  it('returns the original date when no zone is given', () => {
    const d = datetime(2010, 10, 5, 11, 0, 0)
    const dt = new DateWithZone(d)
    expect(dt.rezonedDate()).toEqual(d)
  })

  it('returns the date in the correct zone when given', () => {
    const targetZone = 'America/New_York'
    const currentLocalDate = new Date(2000, 1, 6, 1, 0, 0)
    setMockDate(currentLocalDate)

    const d = new Date(Date.parse('2010-10-05T11:00:00'))
    const dt = new DateWithZone(d, targetZone)
    expect(dt.rezonedDate()).toEqual(
      expectedDate(
        new Date(Date.parse('2010-10-05T11:00:00')),
        currentLocalDate,
        targetZone
      )
    )

    resetMockDate()
  })
})

describe('rezonedDate offset conversion', () => {
  // rezonedDate shifts the instant by (host UTC offset - target UTC offset).
  // The expected values are computed without Intl: the host offset comes from
  // getTimezoneOffset() and the target offsets are known constants.
  const cases: [string, string, number][] = [
    ['2010-10-05T15:00:00Z', 'America/New_York', -4 * 60],
    ['2025-02-25T18:00:00Z', 'America/Vancouver', -8 * 60],
    ['2023-01-01T00:30:45Z', 'Asia/Tokyo', 9 * 60],
    ['2023-06-30T22:00:00Z', 'Europe/Berlin', 2 * 60],
    ['2023-06-30T22:00:00Z', 'UTC', 0],
  ]

  const expectedRezoned = (date: Date, targetOffsetMinutes: number) => {
    const hostOffsetMinutes = -date.getTimezoneOffset()
    return new Date(
      date.getTime() + (hostOffsetMinutes - targetOffsetMinutes) * 60 * 1000
    )
  }

  it.each(cases)('rezones %s into %s', (iso, zone, targetOffset) => {
    const date = new Date(iso)
    // DateWithZone treats 'UTC' as no-op; go through the zone path explicitly
    const rezoned = new DateWithZone(date, zone).rezonedDate()
    const expected = zone === 'UTC' ? date : expectedRezoned(date, targetOffset)
    expect(rezoned.getTime()).toBe(expected.getTime())
  })

  it('does not depend on the sv-SE locale being available', () => {
    // Runtimes without sv-SE locale data (small-icu builds, Hermes, ...)
    // fall back to another locale's layout, e.g. "2/25/2025, 10:00:00 AM".
    const original = Date.prototype.toLocaleString
    const spy = jest
      .spyOn(Date.prototype, 'toLocaleString')
      .mockImplementation(function (this: Date, locale, options) {
        return original.call(
          this,
          locale === 'sv-SE' ? 'en-US' : locale,
          options
        )
      })
    try {
      const date = new Date('2025-02-25T18:00:00Z')
      const rezoned = new DateWithZone(date, 'America/Vancouver').rezonedDate()
      expect(rezoned.getTime()).toBe(expectedRezoned(date, -8 * 60).getTime())
    } finally {
      spy.mockRestore()
    }
  })
})
