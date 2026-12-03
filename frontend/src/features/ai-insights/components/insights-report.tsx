import type { Ref } from "react";
import { CircleAlert, ClipboardCheck, Heart, MessageSquareText, Quote } from "lucide-react";
import type { Report } from "@/features/dashboard/types";

export function InsightsReport({
  report,
  headingRef,
  caption,
}: {
  report: Report;
  headingRef: Ref<HTMLHeadingElement>;
  caption: string;
}) {
  const mentions = (kind: string) =>
    report.topics.reduce((total, topic) => total + (topic.kind === kind ? topic.count : 0), 0);
  const metrics = [
    { label: "Comments analyzed", value: report.commentCount, Icon: MessageSquareText },
    { label: "Praise mentions", value: mentions("praise"), Icon: Heart },
    { label: "Complaint mentions", value: mentions("complaint"), Icon: CircleAlert },
  ];

  return (
    <section
      className="panel insights-report"
      data-motion="enter"
      aria-labelledby="insights-report-title"
    >
      <header className="insights-report-header">
        <div>
          <h2 id="insights-report-title" ref={headingRef} tabIndex={-1}>
            Customer sentiment
          </h2>
          <p>{caption}</p>
        </div>
        <span className="insights-sentiment" data-sentiment={report.sentiment.toLowerCase()}>
          {report.sentiment}
        </span>
      </header>
      <dl className="insights-stats insights-report-stats">
        {metrics.map(({ label, value, Icon }) => (
          <div key={label}>
            <dt>
              <Icon size={16} aria-hidden="true" /> {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="insights-findings-title">Key findings</h3>
      <div className="insights-topics">
        {report.topics.map((topic, index) => (
          <article className="insights-topic" data-kind={topic.kind} key={index}>
            <header>
              <div>
                <span className="insights-topic-tag">
                  {topic.kind === "praise" ? "Positive feedback" : "Needs attention"}
                </span>
                <h4>{topic.title}</h4>
              </div>
              <span>
                {topic.count} {topic.count === 1 ? "mention" : "mentions"}
              </span>
            </header>
            {!!topic.examples.length && (
              <div className="insights-evidence">
                <h5>
                  <Quote size={15} aria-hidden="true" /> Guest comments
                </h5>
                {topic.examples.map((example, i) => (
                  <blockquote key={i}>{example}</blockquote>
                ))}
              </div>
            )}
            <div className="insights-recommendation">
              <h5>
                <ClipboardCheck size={16} aria-hidden="true" /> Suggested action
              </h5>
              <p>{topic.suggestion}</p>
            </div>
          </article>
        ))}
      </div>
      <p className="insights-report-footer">
        A single comment can contribute to more than one finding.
      </p>
    </section>
  );
}
