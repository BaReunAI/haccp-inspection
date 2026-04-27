// 병용식품-HP-01 원·부자재·포장재·입고 육안점검일지
// 1-master.pdf 와 1:1 매칭되는 인쇄 레이아웃 (A4 가로)

const ROWS_PER_PAGE = 14;

export type HP01Row = {
  id: string;
  row_index: number;
  receive_date: string | null;
  item_name: string | null;
  supplier: string | null;
  quantity_kg: number | string | null;
  manufacture_date: string | null;
  expiration_date: string | null;
  visual_appearance: "O" | "X" | null;
  visual_odor: "O" | "X" | null;
  visual_color: "O" | "X" | null;
  visual_cleanliness: "O" | "X" | null;
  vehicle_temp: string | null;
  has_test_report: boolean;
  judgment: "적합" | "부적합" | null;
};

export type HP01Deviation = {
  id: string;
  deviation_date: string;
  deviation_content: string;
  corrective_action: string | null;
  actor_name: string | null;
};

export type HP01PrintProps = {
  year: number;
  month: number;
  documentNo: string; // "병용식품-HP-01"
  effectiveDate: string; // "2024.01.02"
  pageBaseNumber?: number; // 마스터의 "페이지: 214" 같은 값
  ownerName: string;
  approverName: string;
  rows: HP01Row[];
  deviations: HP01Deviation[];
};

const O_X = (v: "O" | "X" | null) => (v === "O" ? "○" : v === "X" ? "×" : "");
const fmtDate = (d: string | null) => (d ? d.replaceAll("-", ".") : "");
const fmtMonthDay = (d: string | null) => {
  if (!d) return "/";
  const [, m, dd] = d.split("-");
  return `${parseInt(m, 10)}/${parseInt(dd, 10)}`;
};

export default function HP01PrintLayout(props: HP01PrintProps) {
  const { rows } = props;
  const totalPages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const pages = Array.from({ length: totalPages }, (_, i) =>
    rows.slice(i * ROWS_PER_PAGE, (i + 1) * ROWS_PER_PAGE)
  );

  return (
    <div className="haccp-print">
      {pages.map((pageRows, idx) => (
        <HP01Page
          key={idx}
          {...props}
          pageRows={pageRows}
          pageIndex={idx}
          totalPages={totalPages}
          isLast={idx === totalPages - 1}
        />
      ))}
      {/* 이탈조치 섹션은 마지막 페이지 본문 아래에 포함됨 (각 페이지 동일) */}
      <style>{`
        .haccp-print { color: #000; font-size: 9pt; line-height: 1.2; }
        .haccp-print table { border-collapse: collapse; width: 100%; }
        .haccp-print th, .haccp-print td {
          border: 1px solid #000;
          padding: 2px 3px;
          text-align: center;
          vertical-align: middle;
          word-break: keep-all;
          background: #fff;
        }
        .haccp-print thead th { background: #f3f4f6; font-weight: 600; }
        .haccp-page { width: 100%; }
        .haccp-page + .haccp-page { margin-top: 12mm; }
        @media print {
          .haccp-page { page-break-after: always; }
          .haccp-page:last-child { page-break-after: auto; }
        }
      `}</style>
    </div>
  );
}

type PageProps = HP01PrintProps & {
  pageRows: HP01Row[];
  pageIndex: number;
  totalPages: number;
  isLast: boolean;
};

function HP01Page({
  year,
  month,
  documentNo,
  effectiveDate,
  pageBaseNumber = 214,
  ownerName,
  approverName,
  pageRows,
  pageIndex,
  totalPages,
  isLast,
  deviations
}: PageProps) {
  // ROWS_PER_PAGE 만큼 빈 행 채우기
  const filled: (HP01Row | null)[] = [...pageRows];
  while (filled.length < ROWS_PER_PAGE) filled.push(null);

  return (
    <div className="haccp-page">
      {/* 상단 헤더: 로고 / HACCP 관리기준서 / 문서 메타 */}
      <table>
        <colgroup>
          <col style={{ width: "12%" }} />
          <col style={{ width: "58%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "20%" }} />
        </colgroup>
        <tbody>
          <tr>
            <td rowSpan={3} style={{ height: "60px" }}>로고</td>
            <td rowSpan={3} style={{ fontSize: "18pt", fontWeight: 700 }}>
              HACCP 관리기준서
            </td>
            <td style={{ background: "#f3f4f6" }}>문서번호</td>
            <td>{documentNo}</td>
          </tr>
          <tr>
            <td style={{ background: "#f3f4f6" }}>제정일</td>
            <td>{effectiveDate}</td>
          </tr>
          <tr>
            <td style={{ background: "#f3f4f6" }}>페이지</td>
            <td>{pageBaseNumber + pageIndex}</td>
          </tr>
        </tbody>
      </table>

      {/* 점검일지 타이틀 + 결재 */}
      <table style={{ marginTop: "1mm" }}>
        <colgroup>
          <col style={{ width: "70%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "12.5%" }} />
          <col style={{ width: "12.5%" }} />
        </colgroup>
        <tbody>
          <tr>
            <td rowSpan={2} style={{ fontSize: "14pt", fontWeight: 700, padding: "8px 0" }}>
              원·부자재· 포장재·입고 육안점검일지
            </td>
            <td rowSpan={2} style={{ background: "#f3f4f6" }}>결<br />재</td>
            <td style={{ background: "#f3f4f6", fontWeight: 600 }}>작성</td>
            <td style={{ background: "#f3f4f6", fontWeight: 600 }}>승 인</td>
          </tr>
          <tr>
            <td>{ownerName}</td>
            <td>{approverName}</td>
          </tr>
        </tbody>
      </table>

      {/* 메타 표 */}
      <table style={{ marginTop: "1mm" }}>
        <colgroup>
          <col style={{ width: "13%" }} />
          <col style={{ width: "37%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "37%" }} />
        </colgroup>
        <tbody>
          <tr>
            <td style={{ background: "#f3f4f6" }}>작성월</td>
            <td>{year}년 {month}월</td>
            <td style={{ background: "#f3f4f6" }}>담당자</td>
            <td>{ownerName}</td>
          </tr>
          <tr>
            <td style={{ background: "#f3f4f6" }}>작성방법</td>
            <td>적합 ○. 부적합 ×<br />(부적합시 반품)</td>
            <td style={{ background: "#f3f4f6" }}>점검주기</td>
            <td>매 입고 시 마다</td>
          </tr>
        </tbody>
      </table>

      {/* 본문 표 */}
      <table style={{ marginTop: "1mm" }}>
        <colgroup>
          <col style={{ width: "5%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "5%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "6%" }} />
          <col style={{ width: "17%" }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2}>입고일</th>
            <th rowSpan={2}>품명</th>
            <th rowSpan={2}>입고업체</th>
            <th rowSpan={2}>입고량<br />(kg)</th>
            <th rowSpan={2}>유통기한 / 제조일</th>
            <th colSpan={4}>육안검사</th>
            <th>차량</th>
            <th rowSpan={2}>시험<br />성적서</th>
            <th rowSpan={2}>판정</th>
          </tr>
          <tr>
            <th>성상</th>
            <th>이미<br />이취</th>
            <th>색택</th>
            <th>청결<br />상태</th>
            <th>차량<br />온도</th>
          </tr>
        </thead>
        <tbody>
          {filled.map((r, i) => (
            <tr key={i} style={{ height: "26px" }}>
              <td>{r ? fmtMonthDay(r.receive_date) : "/"}</td>
              <td>{r?.item_name ?? ""}</td>
              <td>{r?.supplier ?? ""}</td>
              <td>{r?.quantity_kg ?? ""}</td>
              <td>
                {r ? (
                  <>
                    {fmtDate(r.expiration_date)}
                    {r.manufacture_date && (
                      <>
                        <br />/ {fmtDate(r.manufacture_date)}
                      </>
                    )}
                  </>
                ) : (
                  ""
                )}
              </td>
              <td>{r ? O_X(r.visual_appearance) : ""}</td>
              <td>{r ? O_X(r.visual_odor) : ""}</td>
              <td>{r ? O_X(r.visual_color) : ""}</td>
              <td>{r ? O_X(r.visual_cleanliness) : ""}</td>
              <td>{r?.vehicle_temp ?? "℃"}</td>
              <td>{r ? (r.has_test_report ? "○" : "×") : ""}</td>
              <td>
                {r ? (
                  r.judgment === "적합" ? (
                    "☑적합 □부적합"
                  ) : r.judgment === "부적합" ? (
                    "□적합 ☑부적합"
                  ) : (
                    "□적합 □부적합"
                  )
                ) : (
                  "□적합 □부적합"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* 이탈조치 섹션 (마지막 페이지에만) */}
      {isLast && (
        <>
          <p style={{ textAlign: "center", marginTop: "3mm", fontWeight: 600 }}>
            이탈시 개선조치 사항
          </p>
          <table>
            <colgroup>
              <col style={{ width: "12%" }} />
              <col style={{ width: "38%" }} />
              <col style={{ width: "38%" }} />
              <col style={{ width: "12%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>이탈일자</th>
                <th>이탈내용</th>
                <th>개선조치내역</th>
                <th>조치자</th>
              </tr>
            </thead>
            <tbody>
              {(deviations.length > 0 ? deviations : Array(2).fill(null)).map((d, i) => (
                <tr key={i} style={{ height: "26px" }}>
                  <td>{d ? fmtDate(d.deviation_date) : "/"}</td>
                  <td>{d?.deviation_content ?? ""}</td>
                  <td>{d?.corrective_action ?? ""}</td>
                  <td>{d?.actor_name ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <p style={{ textAlign: "center", marginTop: "4mm", fontSize: "9pt" }}>
        - {pageIndex + 1} -{totalPages > 1 && ` / ${totalPages}`}
      </p>
    </div>
  );
}
