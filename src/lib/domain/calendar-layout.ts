function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Assigns non-overlapping column indices to concurrent events so overlapping
 * blocks (e.g. 8:00-8:30 and 8:05-9:05) render side-by-side like Google Calendar.
 */
export function layoutTimedEvents<T extends { startTime: string | null; endTime: string | null }>(
  events: T[],
  hourHeight: number,
  minHeightPx = 20
) {
  const minVisualMinutes = hourHeight > 0 ? (minHeightPx * 60) / hourHeight : 0;

  const items = events
    .filter((e) => Boolean(e.startTime))
    .map((e) => {
      const startM = toMinutes(e.startTime!);
      const rawEndM = Math.min(1440, e.endTime ? toMinutes(e.endTime) : startM + 35);
      const endM = rawEndM > startM ? rawEndM : Math.min(1440, startM + 35);
      const visualEndM = Math.max(endM, startM + minVisualMinutes);
      return { ...e, startM, endM, visualEndM };
    })
    .sort((a, b) => a.startM - b.startM || b.visualEndM - a.visualEndM);

  type Positioned = (typeof items)[number] & { col: number; totalCols: number };
  const positioned: Positioned[] = [];
  let cluster: Array<(typeof items)[number] & { col: number }> = [];
  let clusterEnd = -1;

  function flushCluster() {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      positioned.push({ ...c, totalCols });
    }
    cluster = [];
    clusterEnd = -1;
  }

  const colEnds: number[] = [];
  for (const item of items) {
    if (cluster.length > 0 && item.startM >= clusterEnd) {
      flushCluster();
      colEnds.length = 0;
    }

    let assignedCol = colEnds.findIndex((end) => end <= item.startM);
    if (assignedCol === -1) {
      assignedCol = colEnds.length;
      colEnds.push(item.visualEndM);
    } else {
      colEnds[assignedCol] = item.visualEndM;
    }

    cluster.push({ ...item, col: assignedCol });
    clusterEnd = Math.max(clusterEnd, item.visualEndM);
  }
  flushCluster();

  return positioned.map((item) => ({
    ...item,
    top: (item.startM * hourHeight) / 60,
    height: Math.max(minHeightPx, ((item.endM - item.startM) * hourHeight) / 60),
  }));
}
