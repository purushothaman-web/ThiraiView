export function parseClockMinutes(timeStr) {
  if (typeof timeStr !== 'string' || !/^([01][0-9]|2[0-3]):([0-5][0-9])$/.test(timeStr.trim())) {
    return null;
  }
  const [hh, mm] = timeStr.trim().split(':').map(Number);
  return hh * 60 + mm;
}

export function computeMinutesBetween(startTime, endTime) {
  const start = parseClockMinutes(startTime);
  const end = parseClockMinutes(endTime);
  if (start === null || end === null) {
    return { valid: false, error: 'Enter valid 24-hour times (HH:MM).' };
  }
  if (start === end) {
    return { valid: false, error: 'Start and finish times cannot be identical.' };
  }
  const crossedMidnight = end < start;
  const minutes = crossedMidnight ? 1440 - start + end : end - start;
  return { valid: true, minutes, crossedMidnight };
}

export function formatClockFromOffset(startTime, addMinutes) {
  const start = parseClockMinutes(startTime);
  if (start === null || typeof addMinutes !== 'number') return null;
  const total = start + Math.round(addMinutes);
  const crossedMidnight = total >= 1440;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return {
    time: `${hh}:${mm}`,
    nextDay: crossedMidnight,
  };
}

export function evaluateLocalFit({ availableMinutes, bufferMinutes = 0, graceEnabled = false, runtime }) {
  if (!Number.isFinite(availableMinutes) || availableMinutes <= 0) {
    return { valid: false, allowed: false, reason: 'Invalid time window' };
  }
  if (typeof runtime !== 'number' || !Number.isFinite(runtime) || runtime <= 0) {
    return { valid: false, allowed: false, reason: 'Runtime unknown' };
  }
  const required = Math.round(runtime) + Math.round(bufferMinutes);
  const difference = Math.round(availableMinutes) - required;
  const allowed = difference >= 0 || (Boolean(graceEnabled) && difference >= -15);
  const spare = Math.max(0, difference);
  const overrun = Math.max(0, -difference);

  let reason = 'Fits your window';
  if (difference === 0) reason = 'Fits to the exact minute';
  else if (difference > 0) reason = `${spare} min spare`;
  else if (allowed) reason = `${overrun} min overtime (within 15m grace)`;
  else reason = `${overrun} min over budget`;

  return {
    valid: true,
    required,
    difference,
    allowed,
    spare,
    overrun,
    reason,
  };
}
