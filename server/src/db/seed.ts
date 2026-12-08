import {
  CATEGORY_META,
  computePriorityFromUpvotes,
  type IssueCategory,
  type IssueStatus,
} from '../../../shared/types.js';
import type { DB } from './database.js';
import { hashPassword } from '../utils/crypto.js';

export function seedDatabaseIfEmpty(db: DB): boolean {
  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (existingUsers.cnt > 0) {
    return false;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const residentPass = hashPassword('Resident@123');
    const officialPass = hashPassword('Official@123');

    const insertUser = db.prepare(
      `INSERT INTO users (name, email, password_hash, role, ward) VALUES (?, ?, ?, ?, ?)`
    );

    const r1 = Number(
      insertUser.run('Aarav Mehta', 'resident@localfix.org', residentPass, 'resident', 'Ward 12 - Green Park').lastInsertRowid
    );
    const r2 = Number(
      insertUser.run('Priya Nair', 'priya@localfix.org', residentPass, 'resident', 'Ward 12 - Green Park').lastInsertRowid
    );
    const r3 = Number(
      insertUser.run('Kabir Verma', 'kabir@localfix.org', residentPass, 'resident', 'Ward 7 - Riverfront').lastInsertRowid
    );
    const r4 = Number(
      insertUser.run('Elena Rostova', 'elena@localfix.org', residentPass, 'resident', 'Ward 3 - Central Market').lastInsertRowid
    );
    const officialId = Number(
      insertUser.run('S. Deshmukh (Civic Officer)', 'official@localfix.org', officialPass, 'official', 'Municipal HQ').lastInsertRowid
    );

    // Extra synthetic resident voters so upvote counts match real voter rows
    const extraVoterIds: number[] = [r1, r2, r3, r4];
    for (let i = 1; i <= 14; i++) {
      const vid = Number(
        insertUser.run(`Neighbor ${i}`, `neighbor${i}@localfix.org`, residentPass, 'resident', 'Ward 12 - Green Park').lastInsertRowid
      );
      extraVoterIds.push(vid);
    }

    const sampleIssues: Array<{
      title: string;
      description: string;
      category: IssueCategory;
      status: IssueStatus;
      lat: number;
      lng: number;
      address: string;
      ward: string;
      reporterId: number;
      upvotes: number;
      daysAgo: number;
      resolvedDaysAgo?: number;
      historyNote?: string;
    }> = [
      {
        title: 'Deep waterlogged pothole near Oak & 4th Bus Stop',
        description:
          'A 1.2m wide pothole has formed directly in the bus lane outside Oak Avenue Bus Stop. Two cyclists skidded yesterday evening during rain, and standing water hides the depth.',
        category: 'pothole',
        status: 'in_progress',
        lat: 28.6139,
        lng: 77.209,
        address: '42 Oak Avenue, opposite Bus Stop #14',
        ward: 'Ward 12 - Green Park',
        reporterId: r1,
        upvotes: 17,
        daysAgo: 4,
        historyNote: 'Hot-mix asphalt crew scheduled and barricades placed around perimeter.',
      },
      {
        title: 'Overflowing community garbage bin blocking footpath',
        description:
          'The municipal waste container behind Central Market Gate 2 has not been cleared for 4 days. Garbage bags have spilled onto the pedestrian walkway causing foul odor and stray animal gathering.',
        category: 'garbage',
        status: 'acknowledged',
        lat: 28.6172,
        lng: 77.2135,
        address: 'Central Market Gate 2, Lane B',
        ward: 'Ward 3 - Central Market',
        reporterId: r4,
        upvotes: 9,
        daysAgo: 2,
        historyNote: 'Sanitation supervisor assigned compactor vehicle #SM-08 for morning shift.',
      },
      {
        title: 'Three consecutive streetlights out on Maple Pedestrian Bridge',
        description:
          'Poles #ML-11, #ML-12, and #ML-13 along Maple Footbridge have been completely dark since Tuesday night, creating an unsafe blind spot for evening commuters.',
        category: 'streetlight',
        status: 'submitted',
        lat: 28.6105,
        lng: 77.2048,
        address: 'Maple Pedestrian Overpass, East Approach',
        ward: 'Ward 7 - Riverfront',
        reporterId: r3,
        upvotes: 6,
        daysAgo: 1,
      },
      {
        title: 'Pressurized drinking water pipe leak flooding curb',
        description:
          'Clean water is continuously gushing out from an underground joint beside the transformer box near Cedar Apartments, wasting thousands of liters and softening the road edge.',
        category: 'water_leak',
        status: 'submitted',
        lat: 28.6154,
        lng: 77.2015,
        address: '19 Cedar Enclave Main Road',
        ward: 'Ward 12 - Green Park',
        reporterId: r2,
        upvotes: 15,
        daysAgo: 1,
      },
      {
        title: 'Broken drainage grate on School Zone crosswalk',
        description:
          'The iron storm-drain cover at the St. Xavier School crossing has snapped on one hinge, leaving a 15cm gap right on the pedestrian zebra crossing.',
        category: 'other',
        status: 'resolved',
        lat: 28.6191,
        lng: 77.2075,
        address: 'St. Xavier School North Crossing',
        ward: 'Ward 3 - Central Market',
        reporterId: r1,
        upvotes: 11,
        daysAgo: 6,
        resolvedDaysAgo: 2,
        historyNote: 'Replaced broken cast-iron grate with heavy-duty welded frame and verified flush fit.',
      },
      {
        title: 'Caved-in asphalt patch beside Metro Pillar 28',
        description:
          'Temporary utility trench refill has sunk by 10cm causing sudden jarring drops for two-wheelers.',
        category: 'pothole',
        status: 'submitted',
        lat: 28.6121,
        lng: 77.2158,
        address: 'Metro Pillar 28, Ring Road Service Lane',
        ward: 'Ward 7 - Riverfront',
        reporterId: r3,
        upvotes: 3,
        daysAgo: 0,
      },
    ];

    const year = new Date().getUTCFullYear();

    sampleIssues.forEach((item, idx) => {
      const issueNum = idx + 1;
      const ref = `LF-${year}-${String(issueNum).padStart(4, '0')}`;
      const meta = CATEGORY_META[item.category];
      const priority = computePriorityFromUpvotes(item.upvotes);
      const createdExpr = `datetime('now', '-${item.daysAgo} days')`;
      const resolvedExpr =
        item.resolvedDaysAgo !== undefined
          ? `datetime('now', '-${item.resolvedDaysAgo} days')`
          : 'NULL';

      const res = db
        .prepare(
          `INSERT INTO issues
            (complaint_ref, title, description, category, status, priority, latitude, longitude,
             address, ward, photo_url, photo_alt, upvote_count, department, sla_hours, reporter_id,
             created_at, updated_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ${createdExpr}, ${createdExpr}, ${resolvedExpr})`
        )
        .run(
          ref,
          item.title,
          item.description,
          item.category,
          item.status,
          priority,
          item.lat,
          item.lng,
          item.address,
          item.ward,
          `${meta.label} at ${item.address}`,
          item.upvotes,
          meta.department,
          meta.slaHours,
          item.reporterId
        );

      const issueId = Number(res.lastInsertRowid);

      // Add voter records matching upvote_count
      const voterSet = new Set<number>([item.reporterId]);
      for (const vid of extraVoterIds) {
        if (voterSet.size >= item.upvotes) break;
        voterSet.add(vid);
      }
      const insertVote = db.prepare('INSERT INTO upvotes (issue_id, user_id) VALUES (?, ?)');
      for (const vid of voterSet) {
        insertVote.run(issueId, vid);
      }

      // Initial history entry
      db.prepare(
        `INSERT INTO status_history (issue_id, from_status, to_status, note, changed_by_id, created_at)
         VALUES (?, NULL, 'submitted', ?, ?, ${createdExpr})`
      ).run(
        issueId,
        `Issue reported and complaint ${ref} auto-generated for ${meta.department}.`,
        item.reporterId
      );

      // Official progression entries
      if (item.status !== 'submitted') {
        db.prepare(
          `INSERT INTO status_history (issue_id, from_status, to_status, note, changed_by_id, created_at)
           VALUES (?, 'submitted', 'acknowledged', ?, ?, datetime('now', '-${Math.max(item.daysAgo - 1, 0)} days'))`
        ).run(
          issueId,
          'Complaint reviewed by Municipal Civic Cell and forwarded to field engineer.',
          officialId
        );

        if (item.status === 'in_progress' || item.status === 'resolved') {
          db.prepare(
            `INSERT INTO status_history (issue_id, from_status, to_status, note, changed_by_id, created_at)
             VALUES (?, 'acknowledged', ?, ?, ?, ${item.resolvedDaysAgo !== undefined ? resolvedExpr : "datetime('now', '-1 days')"})`
          ).run(
            issueId,
            item.status,
            item.historyNote ?? 'Status updated by municipal field team.',
            officialId
          );
        }
      }

      // Initial dispatch log
      db.prepare(
        `INSERT INTO complaint_dispatches
          (issue_id, complaint_ref, department, trigger_type, channel, delivery_status, payload_summary, created_at)
         VALUES (?, ?, ?, 'initial_submission', 'municipal_portal_sim', 'simulated', ?, ${createdExpr})`
      ).run(
        issueId,
        ref,
        meta.department,
        `Dispatched ${ref} to ${meta.department} (${meta.email}) [1 upvote]`
      );

      if (priority !== 'normal') {
        db.prepare(
          `INSERT INTO complaint_dispatches
            (issue_id, complaint_ref, department, trigger_type, channel, delivery_status, payload_summary, created_at)
           VALUES (?, ?, ?, 'priority_escalation', 'municipal_portal_sim', 'simulated', ?, datetime('now', '-12 hours'))`
        ).run(
          issueId,
          ref,
          meta.department,
          `Escalated to ${priority.toUpperCase()}: Dispatched ${ref} to ${meta.department} [${item.upvotes} upvotes]`
        );
      }
    });

    db.exec('COMMIT;');
    return true;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
