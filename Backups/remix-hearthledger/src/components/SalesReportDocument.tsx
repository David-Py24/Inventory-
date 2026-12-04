import React from 'react';
import { SalesReportData, computeNiceChartMax } from '../utils/salesReportBuilder';
import { formatCurrency, formatNumber } from '../utils/format';

interface SalesReportDocumentProps {
  report: SalesReportData;
}

export const SalesReportDocument: React.FC<SalesReportDocumentProps> = ({ report }) => {
  const rawMax = Math.max(...report.buckets.map((b) => b.sales), 0);
  const niceMax = computeNiceChartMax(rawMax);
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => Math.round(niceMax * ratio));

  return (
    <div
      className="relative w-full bg-white text-[#262626] shadow-[0_8px_32px_rgba(35,40,30,0.12)] border border-[#DDD6C7] dark:border-[#34392E] overflow-hidden select-text"
      style={{ aspectRatio: '210 / 297' }}
      aria-label={`${report.titleLine1} ${report.titleLine2} preview`}
    >
      <div className="flex h-full flex-col justify-between px-[6.2%] pt-[3.6%] pb-[3.2%]">
        {/* Top Meta + Title + KPIs */}
        <div>
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold text-[#262626]">
            <span className="truncate">{report.websiteLabel}</span>
            <span className="font-bold tabular-nums shrink-0">{report.yearLabel}</span>
          </div>

          <div className="mt-[2.4%] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[22px] sm:text-[30px] lg:text-[34px] font-bold leading-[1.06] tracking-[-0.02em] text-[#262626] uppercase">
                <span className="block">{report.titleLine1}</span>
                <span className="block">{report.titleLine2}</span>
              </h2>
            </div>

            <div
              className="shrink-0 rounded-full px-4 sm:px-6 py-1.5 sm:py-2.5 text-[9.5px] sm:text-[11.5px] font-bold tracking-[0.03em] uppercase text-center whitespace-nowrap"
              style={{
                backgroundColor: report.accentColor,
                color: report.accentTextColor,
              }}
            >
              {report.periodBadge}
            </div>
          </div>

          <hr className="mt-[2.6%] border-0 border-t-[1.5px] border-[#262626]" />

          {/* Headline 3-Column Metrics */}
          <div className="grid grid-cols-12 gap-3 py-[2.2%]">
            <div className="col-span-3">
              <div className="text-[9.5px] sm:text-[11px] font-bold text-[#262626]">Total Sales</div>
              <div className="mt-0.5 text-[16px] sm:text-[22px] font-normal tracking-tight text-[#262626] tabular-nums leading-tight">
                {formatCurrency(report.totalSales)}
              </div>
            </div>

            <div className="col-span-3">
              <div className="text-[9.5px] sm:text-[11px] font-bold text-[#262626]">New Clients</div>
              <div className="mt-0.5 text-[16px] sm:text-[22px] font-normal tracking-tight text-[#262626] tabular-nums leading-tight">
                {formatNumber(report.newClients)}
              </div>
            </div>

            <div className="col-span-6 min-w-0">
              <div className="text-[9.5px] sm:text-[11px] font-bold text-[#262626]">
                Top-Selling Product
              </div>
              <div
                className="mt-0.5 text-[15px] sm:text-[21px] font-normal tracking-tight text-[#262626] leading-tight truncate"
                title={report.topSellingProduct}
              >
                {report.topSellingProduct}
              </div>
            </div>
          </div>

          <hr className="border-0 border-t-[1.5px] border-[#262626]" />
        </div>

        {/* Middle 2-Column Content */}
        <div className="grid grid-cols-12 gap-[4%] flex-1 py-[2.4%] min-h-0">
          {/* Left Column: Sales Overview Table + Bar Chart */}
          <div className="col-span-6 flex flex-col justify-between min-h-0">
            <div>
              <h3 className="text-[12px] sm:text-[14px] font-bold text-[#262626] mb-2">
                Sales Overview
              </h3>

              <table className="w-full border-collapse border border-[#262626] text-[8.5px] sm:text-[10px]">
                <thead>
                  <tr
                    style={{
                      backgroundColor: report.accentColor,
                      color: report.accentTextColor,
                    }}
                  >
                    <th className="border border-[#262626] px-1.5 py-1.5 font-bold text-center whitespace-nowrap">
                      {report.bucketColumnHeader}
                    </th>
                    <th className="border border-[#262626] px-1.5 py-1.5 font-bold text-center whitespace-nowrap">
                      Sales ({report.currencySymbol})
                    </th>
                    <th className="border border-[#262626] px-1.5 py-1.5 font-bold text-center whitespace-nowrap">
                      Clients
                    </th>
                    <th className="border border-[#262626] px-1.5 py-1.5 font-bold text-center">
                      Top Product/Service
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.buckets.map((bucket) => (
                    <tr key={bucket.id} className="bg-white text-[#262626]">
                      <td className="border border-[#262626] px-1.5 py-1.5 text-center whitespace-nowrap">
                        {bucket.label}
                      </td>
                      <td className="border border-[#262626] px-1.5 py-1.5 text-center tabular-nums whitespace-nowrap">
                        {formatCurrency(bucket.sales, {
                          maximumFractionDigits: bucket.sales >= 1000 ? 0 : 2,
                        })}
                      </td>
                      <td className="border border-[#262626] px-1.5 py-1.5 text-center tabular-nums">
                        {formatNumber(bucket.clients)}
                      </td>
                      <td
                        className="border border-[#262626] px-1.5 py-1.5 text-left truncate max-w-[110px]"
                        title={bucket.topProduct}
                      >
                        {bucket.topProduct}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Sales Trend Chart */}
            <div className="mt-3 sm:mt-4">
              <h3 className="text-[12px] sm:text-[14px] font-bold text-[#262626]">
                Sales Trend Chart
              </h3>
              <div className="mt-1.5 mb-1.5 flex items-center justify-center gap-1.5 text-[9px] sm:text-[10px] text-[#3D3D3D]">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: report.accentColor }}
                />
                <span>Sales</span>
              </div>

              <div className="w-full">
                <svg
                  viewBox="0 0 340 210"
                  className="w-full h-auto overflow-visible"
                  role="img"
                  aria-label="Sales trend bar chart"
                >
                  {ticks.map((val, idx) => {
                    const y = 14 + (idx / 4) * 164;
                    return (
                      <g key={`${val}-${idx}`}>
                        <line
                          x1={42}
                          y1={y}
                          x2={334}
                          y2={y}
                          stroke="#E6E6E6"
                          strokeWidth="1"
                        />
                        <text
                          x={36}
                          y={y + 3}
                          textAnchor="end"
                          fill="#4A4A4A"
                          fontSize="8.5"
                          className="tabular-nums"
                        >
                          {formatNumber(val)}
                        </text>
                      </g>
                    );
                  })}

                  {report.buckets.map((bucket, idx) => {
                    const count = Math.max(1, report.buckets.length);
                    const plotW = 292;
                    const slotW = plotW / count;
                    const barW = Math.min(52, Math.max(18, slotW * 0.72));
                    const centerX = 42 + slotW * idx + slotW / 2;
                    const barH =
                      niceMax > 0
                        ? Math.max(bucket.sales > 0 ? 3 : 0, (bucket.sales / niceMax) * 164)
                        : 0;
                    const y = 178 - barH;
                    const x = centerX - barW / 2;
                    const r = Math.min(5, barW / 2, barH);

                    return (
                      <g key={bucket.id}>
                        {barH > 0 && (
                          <path
                            d={`M ${x} ${178} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + barW - r} ${y} Q ${x + barW} ${y} ${x + barW} ${y + r} L ${x + barW} ${178} Z`}
                            fill={report.accentColor}
                          />
                        )}
                        <text
                          x={centerX}
                          y={195}
                          textAnchor="middle"
                          fill="#3D3D3D"
                          fontSize="8.5"
                        >
                          {bucket.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* Right Column: Insights & Challenges + Next Steps */}
          <div className="col-span-6 flex flex-col justify-between min-h-0">
            <div className="space-y-2.5">
              <h3 className="text-[12px] sm:text-[14px] font-bold text-[#262626]">
                Insights &amp; Challenges
              </h3>

              <div>
                <h4 className="text-[10.5px] sm:text-[12px] font-bold text-[#262626] mb-1">
                  Insights
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-[9px] sm:text-[10.5px] leading-[1.45] text-[#333333]">
                  {report.insights
                    .filter((item) => item.trim().length > 0)
                    .map((item, idx) => (
                      <li key={`insight-${idx}`}>{item}</li>
                    ))}
                </ul>
              </div>

              <div>
                <h4 className="text-[10.5px] sm:text-[12px] font-bold text-[#262626] mb-1">
                  Challenges
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-[9px] sm:text-[10.5px] leading-[1.45] text-[#333333]">
                  {report.challenges
                    .filter((item) => item.trim().length > 0)
                    .map((item, idx) => (
                      <li key={`challenge-${idx}`}>{item}</li>
                    ))}
                </ul>
              </div>
            </div>

            <div className="pt-2">
              <hr className="border-0 border-t-[1.5px] border-[#262626] mb-2.5" />
              <h3 className="text-[12px] sm:text-[14px] font-bold text-[#262626] mb-1.5">
                Next Steps
              </h3>
              <ul className="list-disc pl-4 space-y-1 text-[9px] sm:text-[10.5px] leading-[1.45] text-[#333333]">
                {report.nextSteps
                  .filter((item) => item.trim().length > 0)
                  .map((item, idx) => (
                    <li key={`step-${idx}`}>{item}</li>
                  ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Financial Highlights */}
        <div>
          <hr className="border-0 border-t-[1.5px] border-[#262626]" />
          <div className="pt-[2%] pb-[2.2%]">
            <h3 className="text-[12px] sm:text-[14px] font-bold text-[#262626] mb-2">
              Financial Highlights
            </h3>
            <div className="grid grid-cols-4 gap-2 pl-[2%]">
              <div>
                <div className="text-[8.5px] sm:text-[10px] text-[#3D3D3D]">Gross Revenue:</div>
                <div className="mt-0.5 text-[14px] sm:text-[20px] font-normal text-[#262626] tabular-nums leading-tight">
                  {formatCurrency(report.grossRevenue)}
                </div>
              </div>
              <div>
                <div className="text-[8.5px] sm:text-[10px] text-[#3D3D3D]">
                  Cost of Goods Sold (COGS)
                </div>
                <div className="mt-0.5 text-[14px] sm:text-[20px] font-normal text-[#262626] tabular-nums leading-tight">
                  {formatCurrency(report.cogs)}
                </div>
              </div>
              <div>
                <div className="text-[8.5px] sm:text-[10px] text-[#3D3D3D]">Net Profit</div>
                <div className="mt-0.5 text-[14px] sm:text-[20px] font-normal text-[#262626] tabular-nums leading-tight">
                  {formatCurrency(report.netProfit)}
                </div>
              </div>
              <div>
                <div className="text-[8.5px] sm:text-[10px] text-[#3D3D3D]">Profit Margin</div>
                <div className="mt-0.5 text-[14px] sm:text-[20px] font-normal text-[#262626] tabular-nums leading-tight">
                  {report.profitMargin.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
          <hr className="border-0 border-t-[1.5px] border-[#262626]" />
        </div>
      </div>

      {/* Bottom Two-Tone Accent Bar */}
      <div className="absolute inset-x-0 bottom-0 flex h-[8px] sm:h-[10px]">
        <div className="w-1/2 bg-[#9A9A9A]" />
        <div className="w-1/2" style={{ backgroundColor: report.accentColor }} />
      </div>
    </div>
  );
};
