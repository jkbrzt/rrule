import IterResult from './iterresult'
import { RRule } from './rrule'
import { DateWithZone } from './datewithzone'
import { createRuleIterator } from './iter'
import { ONE_DAY, sort } from './dateutil'
import { QueryMethodTypes, IterResultType } from './types'

interface DateStream {
  head: Date | null
  next: () => Date | null
}

function createRDateIterator(rdates: Date[]): () => Date | null {
  let index = 0
  return () => (index < rdates.length ? rdates[index++] : null)
}

function createStream(
  next: () => Date | null,
  minTimeBound: number | null
): DateStream | null {
  let head = next()
  if (minTimeBound !== null) {
    while (head !== null && head.getTime() < minTimeBound) {
      head = next()
    }
  }
  return head !== null ? { head, next } : null
}

export function iterSet<M extends QueryMethodTypes>(
  iterResult: IterResult<M>,
  _rrule: RRule[],
  _exrule: RRule[],
  _rdate: Date[],
  _exdate: Date[],
  tzid: string | undefined
) {
  const _exdateHash: { [k: number]: boolean } = {}

  _exdate.forEach(function (date) {
    const zonedDate = new DateWithZone(date, tzid).rezonedDate()
    _exdateHash[Number(zonedDate)] = true
  })

  const exStreams: DateStream[] = []
  _exrule.forEach(function (rrule) {
    const stream = createStream(createRuleIterator(rrule.options), null)
    if (stream) {
      exStreams.push(stream)
    }
  })

  function isExcluded(dt: number) {
    if (_exdateHash[dt]) {
      return true
    }

    for (let i = exStreams.length - 1; i >= 0; i--) {
      const stream = exStreams[i]
      while (stream.head !== null && stream.head.getTime() <= dt) {
        const exTime = stream.head.getTime()
        if (exTime >= dt - ONE_DAY) {
          _exdateHash[exTime] = true
        }
        stream.head = stream.next()
      }
      if (stream.head === null) {
        exStreams.splice(i, 1)
      }
    }

    return !!_exdateHash[dt]
  }

  const minTimeBound = iterResult.minDate ? iterResult.minDate.getTime() : null
  const streams: DateStream[] = []

  if (_rdate.length) {
    const zonedRdates = _rdate.map(function (date) {
      const zonedDate = new DateWithZone(date, tzid).rezonedDate()
      return new Date(zonedDate.getTime())
    })
    sort(zonedRdates)
    const rdateStream = createStream(
      createRDateIterator(zonedRdates),
      minTimeBound
    )
    if (rdateStream) {
      streams.push(rdateStream)
    }
  }

  _rrule.forEach(function (rrule) {
    const stream = createStream(createRuleIterator(rrule.options), minTimeBound)
    if (stream) {
      streams.push(stream)
    }
  })

  while (streams.length > 0) {
    let minDate = streams[0].head
    let minTime = minDate.getTime()

    for (let i = 1; i < streams.length; i++) {
      const candidate = streams[i].head
      const candidateTime = candidate.getTime()
      if (candidateTime < minTime) {
        minDate = candidate
        minTime = candidateTime
      }
    }

    for (let i = streams.length - 1; i >= 0; i--) {
      const stream = streams[i]
      while (stream.head !== null && stream.head.getTime() === minTime) {
        stream.head = stream.next()
      }
      if (stream.head === null) {
        streams.splice(i, 1)
      }
    }

    if (iterResult.maxDate && minDate > iterResult.maxDate) {
      break
    }

    if (!isExcluded(minTime)) {
      _exdateHash[minTime] = true
      if (!iterResult.accept(minDate)) {
        break
      }
    }
  }

  const res = iterResult._result
  sort(res)
  switch (iterResult.method) {
    case 'all':
    case 'between':
      return res as IterResultType<M>
    case 'before':
      return ((res.length && res[res.length - 1]) || null) as IterResultType<M>
    case 'after':
    default:
      return ((res.length && res[0]) || null) as IterResultType<M>
  }
}
