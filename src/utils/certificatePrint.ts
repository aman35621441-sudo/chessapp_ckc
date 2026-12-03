import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { AcademyCertificate, TournamentResultRecord } from '@/types/api';
import { formatDateShort } from '@/utils/format';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOfficialCertificateHtml(cert: {
  heading: string;
  playerName: string;
  description: string;
  category: string;
  dateText: string;
  levelText: string;
  rankText: string;
  ckcPlayerId: string;
  certificateCode: string;
}): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page {
      size: A4 landscape;
      margin: 0;
    }
    html, body {
      width: 297mm;
      height: 210mm;
      margin: 0;
      padding: 0;
      background: #F5EFE3;
      color: #171717;
      font-family: Georgia, "Times New Roman", serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 297mm;
      height: 210mm;
      box-sizing: border-box;
      padding: 11mm;
      background: radial-gradient(circle at 50% 45%, #FFFFFF 0%, #F5EFE3 72%, #EDE2CE 100%);
      position: relative;
      overflow: hidden;
    }
    .outer-border {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      border: 2.5px solid #C8A45D;
      padding: 4mm;
      position: relative;
    }
    .inner-border {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      border: 1.5px solid #722F37;
      padding: 9mm 14mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      text-align: center;
    }
    .brand-title {
      font-size: 24pt;
      letter-spacing: 3px;
      font-weight: 700;
      color: #171717;
      margin: 0;
    }
    .brand-tag {
      font-family: Arial, sans-serif;
      font-size: 9pt;
      letter-spacing: 3.2px;
      color: #722F37;
      margin-top: 3px;
      font-weight: 700;
    }
    .banner {
      background: linear-gradient(90deg, #521F25, #722F37, #521F25);
      border: 2px solid #C8A45D;
      color: #F5EFE3;
      padding: 8px 34px;
      font-size: 20pt;
      letter-spacing: 2.4px;
      font-weight: 700;
      border-radius: 4px;
    }
    .presented {
      font-style: italic;
      font-size: 12pt;
      color: #44403C;
    }
    .player-name {
      font-size: 30pt;
      font-weight: 700;
      color: #722F37;
      border-bottom: 1.5px solid #C8A45D;
      padding: 0 28px 6px 28px;
      max-width: 90%;
    }
    .desc {
      font-family: Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.55;
      color: #171717;
      max-width: 225mm;
    }
    .meta-row {
      display: flex;
      justify-content: center;
      gap: 14px;
      width: 100%;
      font-family: Arial, sans-serif;
    }
    .meta-box {
      border: 1px solid #C8A45D;
      background: rgba(255, 255, 255, 0.85);
      padding: 6px 12px;
      min-width: 34mm;
      border-radius: 4px;
    }
    .meta-label {
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #722F37;
      font-weight: 700;
    }
    .meta-val {
      font-size: 9.5pt;
      font-weight: 700;
      color: #171717;
      margin-top: 2px;
    }
    .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      width: 100%;
      padding-top: 6px;
      font-family: Arial, sans-serif;
    }
    .sig {
      width: 62mm;
      border-top: 1px solid #171717;
      padding-top: 4px;
      font-size: 9pt;
    }
    .verify-box {
      font-size: 8.5pt;
      color: #171717;
      line-height: 1.4;
    }
    .bottom-strip {
      width: 100%;
      background: #171717;
      color: #C8A45D;
      font-family: Arial, sans-serif;
      font-size: 8.5pt;
      letter-spacing: 1.8px;
      padding: 5px 12px;
      display: flex;
      justify-content: space-between;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="outer-border">
      <div class="inner-border">
        <div>
          <p class="brand-title">CHESS KNIGHT CLUB</p>
          <div class="brand-tag">THINK. COMPETE. CONQUER.</div>
        </div>

        <div class="banner">${escapeHtml(cert.heading)}</div>

        <div class="presented">This is proudly presented to</div>
        <div class="player-name">${escapeHtml(cert.playerName)}</div>

        <div class="desc">${escapeHtml(cert.description)}</div>

        <div class="meta-row">
          <div class="meta-box">
            <div class="meta-label">Category</div>
            <div class="meta-val">${escapeHtml(cert.category)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">Date</div>
            <div class="meta-val">${escapeHtml(cert.dateText)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">Level</div>
            <div class="meta-val">${escapeHtml(cert.levelText)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">Standing</div>
            <div class="meta-val">${escapeHtml(cert.rankText)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">CKC Player ID</div>
            <div class="meta-val">${escapeHtml(cert.ckcPlayerId)}</div>
          </div>
        </div>

        <div class="footer-row">
          <div class="sig">
            <strong>Aman Kumar</strong><br/>Founder &amp; President, Chess Knight Club
          </div>
          <div class="verify-box">
            <strong>Certificate ID:</strong> ${escapeHtml(cert.certificateCode)}<br/>
            Verify at: www.chessknightclub.in/verify
          </div>
          <div class="sig">
            <strong>Tournament Director</strong><br/>Chess Knight Club
          </div>
        </div>

        <div class="bottom-strip">
          <span>www.chessknightclub.in</span>
          <span>CHESS KNIGHT CLUB OFFICIAL RECORD</span>
          <span>THINK. COMPETE. CONQUER.</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function exportTournamentCertificatePdf(
  result: TournamentResultRecord,
  fallbackPlayerId?: string | null,
): Promise<void> {
  const rankLabel =
    result.positionLabel ||
    (result.rank === 1
      ? '1st Position'
      : result.rank === 2
        ? '2nd Position'
        : result.rank === 3
          ? '3rd Position'
          : `Rank #${result.rank}`);

  const html = buildOfficialCertificateHtml({
    heading: result.certificateType || 'CERTIFICATE OF ACHIEVEMENT',
    playerName: result.playerName,
    description: `In recognition of securing ${rankLabel} in the ${result.categoryName ?? result.categoryKey ?? 'Official'} Category of ${result.tournamentTitle ?? 'Chess Knight Club Tournament'}, organised by Chess Knight Club.`,
    category: result.categoryName ?? result.categoryKey ?? 'Open',
    dateText: formatDateShort(result.tournamentDate ?? result.createdAtIso),
    levelText: result.level ?? 'Club / District',
    rankText: rankLabel,
    ckcPlayerId: result.ckcPlayerId || fallbackPlayerId || 'VERIFIED',
    certificateCode: result.certificateCode || result.id,
  });

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share Official CKC Certificate',
    });
  }
}

export async function exportAcademyCertificatePdf(
  cert: AcademyCertificate,
  fallbackPlayerName: string,
  fallbackPlayerId?: string | null,
): Promise<void> {
  const html = buildOfficialCertificateHtml({
    heading: 'CERTIFICATE OF COMPLETION',
    playerName: cert.playerName || fallbackPlayerName,
    description: `For successfully completing ${cert.courseTitle ?? 'Chess Knight Club Academy Program'}, demonstrating discipline, tactical mastery, and sportsmanship.`,
    category: cert.courseTitle ?? 'CKC Academy',
    dateText: formatDateShort(cert.issuedAtIso),
    levelText: 'CKC Academy',
    rankText: 'Graduated',
    ckcPlayerId: cert.ckcPlayerId || fallbackPlayerId || 'ACADEMY',
    certificateCode: cert.code,
  });

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share CKC Academy Certificate',
    });
  }
}
