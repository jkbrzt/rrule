import IterResult from '../iterresult'
import { ParsedOptions, freqIsDailyOrGreater, QueryMethodTypes } from '../types'
import { combine, fromOrdinal, MAXYEAR } from '../dateutil'
import Iterinfo from '../iterinfo/index'
import { RRule } from '../rrule'
import { buildTimeset } from '../parseoptions'
import { notEmpty, includes, isPresent } from '../helpers'
import { DateWithZone } from '../datewithzone'
import { buildPoslist } from './poslist'
import { Time, DateTime } from '../datetime'

export function iter<M extends QueryMethodTypes>(
  iterResult: IterResult<M>,
  options: ParsedOptions
) {
  const next = createRuleIterator(options)

  for (;;) {
    const date = next()
    if (!date || !iterResult.accept(date)) {
      return emitResult(iterResult)
    }
  }
}

export function createRuleIterator(options: ParsedOptions): () => Date | null {
  const { dtstart, freq, interval, until, bysetpos } = options

  let count = options.count
  if (count === 0 || interval === 0) {
    return () => null
  }

  const counterDate = DateTime.fromDate(dtstart)

  const ii = new Iterinfo(options)
  ii.rebuild(counterDate.year, counterDate.month)

  let timeset = makeTimeset(ii, counterDate, options)
  const usePoslist = notEmpty(bysetpos)

  let done = false
  let inCycle = false
  let filtered = false
  let dayset: (number | null)[] = []
  let end = 0
  let j = 0
  let k = 0
  let currentDayDate: Date | null = null
  let poslist: Date[] = []
  let posIndex = 0

  return function (): Date | null {
    if (done) {
      return null
    }

    for (;;) {
      if (!inCycle) {
        const nextDayset = ii.getdayset(freq)(
          counterDate.year,
          counterDate.month,
          counterDate.day
        )
        dayset = nextDayset[0]
        const start = nextDayset[1]
        end = nextDayset[2]

        filtered = removeFilteredDays(dayset, start, end, ii, options)

        if (usePoslist) {
          poslist = buildPoslist(bysetpos, timeset, start, end, ii, dayset)
          posIndex = 0
        } else {
          j = start
          currentDayDate = null
        }
        inCycle = true
      }

      if (usePoslist) {
        while (posIndex < poslist.length) {
          const res = poslist[posIndex++]
          if (until && res > until) {
            done = true
            return null
          }

          if (res >= dtstart) {
            const rezonedDate = rezoneIfNeeded(res, options)
            if (count) {
              --count
              if (!count) {
                done = true
              }
            }
            return rezonedDate
          }
        }
      } else {
        while (j < end) {
          if (currentDayDate === null) {
            const currentDay = dayset[j]
            if (!isPresent(currentDay)) {
              j++
              continue
            }
            currentDayDate = fromOrdinal(ii.yearordinal + currentDay)
            k = 0
          }

          while (k < timeset.length) {
            const time = timeset[k++]
            const res = combine(currentDayDate, time)
            if (until && res > until) {
              done = true
              return null
            }

            if (res >= dtstart) {
              const rezonedDate = rezoneIfNeeded(res, options)
              if (count) {
                --count
                if (!count) {
                  done = true
                }
              }
              return rezonedDate
            }
          }

          currentDayDate = null
          j++
        }
      }

      inCycle = false

      if (options.interval === 0) {
        done = true
        return null
      }

      // Handle frequency and interval
      counterDate.add(options, filtered)

      if (counterDate.year > MAXYEAR) {
        done = true
        return null
      }

      if (!freqIsDailyOrGreater(freq)) {
        timeset = ii.gettimeset(freq)(
          counterDate.hour,
          counterDate.minute,
          counterDate.second,
          0
        )
      }

      ii.rebuild(counterDate.year, counterDate.month)
    }
  }
}

function isFiltered(
  ii: Iterinfo,
  currentDay: number,
  options: ParsedOptions
): boolean {
  const {
    bymonth,
    byweekno,
    byweekday,
    byeaster,
    bymonthday,
    bynmonthday,
    byyearday,
  } = options

  return (
    (notEmpty(bymonth) && !includes(bymonth, ii.mmask[currentDay])) ||
    (notEmpty(byweekno) && !ii.wnomask[currentDay]) ||
    (notEmpty(byweekday) && !includes(byweekday, ii.wdaymask[currentDay])) ||
    (notEmpty(ii.nwdaymask) && !ii.nwdaymask[currentDay]) ||
    (byeaster !== null && !includes(ii.eastermask, currentDay)) ||
    ((notEmpty(bymonthday) || notEmpty(bynmonthday)) &&
      !includes(bymonthday, ii.mdaymask[currentDay]) &&
      !includes(bynmonthday, ii.nmdaymask[currentDay])) ||
    (notEmpty(byyearday) &&
      ((currentDay < ii.yearlen &&
        !includes(byyearday, currentDay + 1) &&
        !includes(byyearday, -ii.yearlen + currentDay)) ||
        (currentDay >= ii.yearlen &&
          !includes(byyearday, currentDay + 1 - ii.yearlen) &&
          !includes(byyearday, -ii.nextyearlen + currentDay - ii.yearlen))))
  )
}

function rezoneIfNeeded(date: Date, options: ParsedOptions) {
  return new DateWithZone(date, options.tzid).rezonedDate()
}

function emitResult<M extends QueryMethodTypes>(iterResult: IterResult<M>) {
  return iterResult.getValue()
}

function removeFilteredDays(
  dayset: (number | null)[],
  start: number,
  end: number,
  ii: Iterinfo,
  options: ParsedOptions
) {
  let filtered = false
  for (let dayCounter = start; dayCounter < end; dayCounter++) {
    const currentDay = dayset[dayCounter]

    filtered = isFiltered(ii, currentDay, options)

    if (filtered) dayset[currentDay] = null
  }

  return filtered
}

function makeTimeset(
  ii: Iterinfo,
  counterDate: DateTime,
  options: ParsedOptions
): Time[] | null {
  const { freq, byhour, byminute, bysecond } = options

  if (freqIsDailyOrGreater(freq)) {
    return buildTimeset(options)
  }

  if (
    (freq >= RRule.HOURLY &&
      notEmpty(byhour) &&
      !includes(byhour, counterDate.hour)) ||
    (freq >= RRule.MINUTELY &&
      notEmpty(byminute) &&
      !includes(byminute, counterDate.minute)) ||
    (freq >= RRule.SECONDLY &&
      notEmpty(bysecond) &&
      !includes(bysecond, counterDate.second))
  ) {
    return []
  }

  return ii.gettimeset(freq)(
    counterDate.hour,
    counterDate.minute,
    counterDate.second,
    counterDate.millisecond
  )
}
