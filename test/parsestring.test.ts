import { RRule } from '../src/rrule'
import { parseString } from '../src/parsestring'
import { Options, Frequency } from '../src/types'
import { datetime } from './lib/utils'

describe('parseString', () => {
  it('parses valid single lines of rrules', function () {
    const expectations: [string, Partial<Options>][] = [
      [
        'FREQ=WEEKLY;UNTIL=20100101T000000Z',
        { freq: RRule.WEEKLY, until: datetime(2010, 1, 1, 0, 0, 0) },
      ],

      // Parse also `date` but return `date-time`
      [
        'FREQ=WEEKLY;UNTIL=20100101',
        { freq: RRule.WEEKLY, until: datetime(2010, 1, 1, 0, 0, 0) },
      ],
      [
        'DTSTART;TZID=America/New_York:19970902T090000',
        {
          dtstart: datetime(1997, 9, 2, 9, 0, 0),
          tzid: 'America/New_York',
        },
      ],
      [
        'RRULE:DTSTART;TZID=America/New_York:19970902T090000',
        {
          dtstart: datetime(1997, 9, 2, 9, 0, 0),
          tzid: 'America/New_York',
        },
      ],
    ]

    expectations.forEach(function (item) {
      const s = item[0]
      const s2 = item[1]
      // s
      expect(parseString(s)).toEqual(s2)
    })
  })

  it('parses multiline rules', () => {
    const expectations: [string, Partial<Options>][] = [
      [
        'DTSTART;TZID=America/New_York:19970902T090000\nRRULE:FREQ=WEEKLY;UNTIL=20100101T000000Z',
        {
          dtstart: datetime(1997, 9, 2, 9, 0, 0),
          tzid: 'America/New_York',
          freq: RRule.WEEKLY,
          until: datetime(2010, 1, 1, 0, 0, 0),
        },
      ],
      [
        'DTSTART:19970902T090000Z\n' + 'RRULE:FREQ=YEARLY;COUNT=3\n',
        {
          dtstart: datetime(1997, 9, 2, 9, 0, 0),
          freq: RRule.YEARLY,
          count: 3,
        },
      ],
    ]

    expectations.forEach(function (item) {
      const s = item[0]
      const s2 = item[1]
      // s
      expect(parseString(s)).toEqual(s2)
    })
  })

  it('keeps unset recurrence parts null in parsed options', () => {
    const rule = RRule.fromString(
      'DTSTART:19760101T000000\n' +
        'RRULE:FREQ=DAILY;INTERVAL=1;BYHOUR=0;BYMINUTE=0;BYSECOND=0'
    )

    expect(rule.options.bysetpos).toBeNull()
    expect(rule.options.bymonth).toBeNull()
    expect(rule.options.byyearday).toBeNull()
    expect(rule.options.byweekno).toBeNull()
    expect(rule.options.byweekday).toBeNull()
  })

  it('parses legacy dtstart in rrule', () => {
    const expectations: [string, Partial<Options>][] = [
      [
        'RRULE:FREQ=WEEKLY;DTSTART;TZID=America/New_York:19970902T090000',
        {
          freq: Frequency.WEEKLY,
          dtstart: datetime(1997, 9, 2, 9, 0, 0),
          tzid: 'America/New_York',
        },
      ],
    ]

    expectations.forEach(function (item) {
      const s = item[0]
      const s2 = item[1]
      // s
      expect(parseString(s)).toEqual(s2)
    })
  })
})
