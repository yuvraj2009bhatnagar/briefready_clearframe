import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import regularFont from "../assets/fonts/PlusJakartaSans-Regular.ttf?url";
import semiboldFont from "../assets/fonts/PlusJakartaSans-SemiBold.ttf?url";
import boldFont from "../assets/fonts/PlusJakartaSans-Bold.ttf?url";
import type { ClientSummary, SummaryAgreedItem, SummaryCheckItem } from "../utils/buildClientSummary";
import { summaryDocumentTitle } from "../utils/buildClientSummary";

Font.register({
  family: "Plus Jakarta Sans",
  fonts: [
    { src: regularFont, fontWeight: 400 },
    { src: semiboldFont, fontWeight: 600 },
    { src: boldFont, fontWeight: 700 },
  ],
});

const COLORS = {
  page: "#FBF7F1",
  ink: "#1E2433",
  muted: "#596070",
  line: "#E4DCD0",
  white: "#FFFFFF",
  cobalt: "#2546C7",
};

interface Tone {
  bg: string;
  border: string;
  ink: string;
  left: string;
}

const TONES: Record<"mint" | "amber" | "coral" | "cobalt", Tone> = {
  mint: { bg: "#E7F4EC", border: "#BFDFC9", ink: "#1E6B48", left: "#2C7A55" },
  amber: { bg: "#FFF3DA", border: "#EDD3A0", ink: "#7A4B00", left: "#B7791F" },
  coral: { bg: "#FCE9E3", border: "#F0C3B6", ink: "#9E3B2B", left: "#BC4B37" },
  cobalt: { bg: "#E9EEFC", border: "#C7D3F4", ink: "#1F3FA8", left: "#2546C7" },
};

const styles = StyleSheet.create({
  page: {
    backgroundColor: COLORS.page,
    color: COLORS.ink,
    fontFamily: "Plus Jakarta Sans",
    fontSize: 10.5,
    lineHeight: 1.45,
    paddingTop: 42,
    paddingHorizontal: 40,
    paddingBottom: 58,
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: COLORS.cobalt,
  },
  header: {
    marginBottom: 18,
  },
  eyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.7,
    textTransform: "uppercase",
    color: COLORS.cobalt,
    marginBottom: 7,
  },
  title: {
    fontSize: 23,
    fontWeight: 700,
    lineHeight: 1.2,
    color: COLORS.ink,
    marginBottom: 9,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 1,
  },
  metaItem: {
    marginRight: 22,
    marginBottom: 3,
  },
  metaLabel: {
    fontSize: 7.5,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: COLORS.muted,
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 10,
    fontWeight: 600,
    color: COLORS.ink,
  },
  rule: {
    height: 1,
    backgroundColor: COLORS.line,
    marginTop: 11,
  },
  section: {
    marginTop: 16,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  symbolBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    marginTop: 1,
  },
  symbolText: {
    fontSize: 9.5,
    fontWeight: 700,
    lineHeight: 1,
  },
  sectionHeadingText: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: COLORS.ink,
    lineHeight: 1.25,
  },
  sectionIntro: {
    fontSize: 9.5,
    color: COLORS.muted,
    lineHeight: 1.4,
    marginTop: 2,
  },
  glance: {
    marginTop: 2,
  },
  glanceSentence: {
    fontSize: 11,
    lineHeight: 1.5,
    color: COLORS.ink,
  },
  factsRow: {
    flexDirection: "row",
    marginTop: 11,
  },
  fact: {
    flexGrow: 1,
    flexBasis: 0,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  factGap: {
    marginRight: 8,
  },
  factLabel: {
    fontSize: 7.5,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: COLORS.muted,
    marginBottom: 3,
  },
  factValue: {
    fontSize: 12,
    fontWeight: 700,
    lineHeight: 1.25,
    color: COLORS.ink,
  },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderLeftWidth: 3,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 6,
  },
  cardText: {
    fontSize: 10.5,
    lineHeight: 1.45,
    color: COLORS.ink,
  },
  quote: {
    fontSize: 9.5,
    lineHeight: 1.45,
    color: COLORS.muted,
    marginTop: 4,
  },
  quoteLabel: {
    fontWeight: 600,
  },
  question: {
    fontSize: 10,
    fontWeight: 600,
    lineHeight: 1.4,
    color: COLORS.ink,
    marginTop: 6,
  },
  questionLabel: {
    fontWeight: 700,
  },
  answerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 9,
  },
  answerHint: {
    fontSize: 8,
    color: COLORS.muted,
    marginRight: 7,
    marginBottom: 2,
  },
  answerLine: {
    flex: 1,
    height: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#D8CFC2",
  },
  deliverCard: {
    backgroundColor: TONES.cobalt.bg,
    borderWidth: 1,
    borderColor: TONES.cobalt.border,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  deliverCardGap: {
    marginTop: 6,
  },
  deliverRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 7,
  },
  deliverRowLast: {
    marginBottom: 0,
  },
  deliverTick: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.cobalt,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    marginTop: 1,
  },
  deliverTickText: {
    fontSize: 8,
    fontWeight: 700,
    color: COLORS.white,
    lineHeight: 1,
  },
  deliverText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 1.45,
    color: COLORS.ink,
  },
  nextCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  stepNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.cobalt,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 9,
    marginTop: 0.5,
  },
  stepNumText: {
    fontSize: 9,
    fontWeight: 700,
    color: COLORS.white,
    lineHeight: 1,
  },
  stepText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 1.45,
    color: COLORS.ink,
  },
  approvalRow: {
    flexDirection: "row",
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  signature: {
    flex: 1,
    marginRight: 20,
  },
  signatureLast: {
    marginRight: 0,
  },
  signatureLabel: {
    fontSize: 7.5,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: COLORS.muted,
    marginBottom: 13,
  },
  signatureLine: {
    height: 1,
    backgroundColor: "#CFC6BA",
  },
  footerRule: {
    position: "absolute",
    left: 40,
    right: 40,
    top: 795,
    height: 1,
    backgroundColor: COLORS.line,
  },
  footerLeft: {
    position: "absolute",
    left: 40,
    top: 804,
    fontSize: 8.5,
    color: COLORS.muted,
  },
  footerRight: {
    position: "absolute",
    right: 40,
    top: 804,
    fontSize: 8.5,
    color: COLORS.muted,
  },
});

function SectionHeading({
  tone,
  symbol,
  title,
  intro,
}: {
  tone: Tone;
  symbol: string;
  title: string;
  intro: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View
        style={[
          styles.symbolBadge,
          { backgroundColor: tone.bg, borderColor: tone.border },
        ]}
      >
        <Text style={[styles.symbolText, { color: tone.ink }]}>{symbol}</Text>
      </View>
      <View style={styles.sectionHeadingText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionIntro}>{intro}</Text>
      </View>
    </View>
  );
}

function AgreedCard({ item }: { item: SummaryAgreedItem }) {
  return (
    <View
      style={[styles.card, { borderLeftColor: TONES.mint.left }]}
      wrap={false}
    >
      <Text style={styles.cardText}>{item.text}</Text>
      {item.quote ? (
        <Text style={styles.quote}>
          <Text style={[styles.quoteLabel, { color: TONES.mint.ink }]}>
            {item.quoteLabel || "You said"}:{" "}
          </Text>
          “{item.quote}”
        </Text>
      ) : null}
    </View>
  );
}

function CheckCard({ item }: { item: SummaryCheckItem }) {
  return (
    <View
      style={[styles.card, { borderLeftColor: TONES.amber.left }]}
      wrap={false}
    >
      <Text style={styles.cardText}>{item.text}</Text>
      {item.quote ? (
        <Text style={styles.quote}>
          <Text style={[styles.quoteLabel, { color: TONES.amber.ink }]}>
            {item.quoteLabel || "You said"}:{" "}
          </Text>
          “{item.quote}”
        </Text>
      ) : null}
      <Text style={styles.question}>
        <Text style={[styles.questionLabel, { color: TONES.amber.ink }]}>
          Quick question:{" "}
        </Text>
        {item.question}
      </Text>
    </View>
  );
}

function QuestionCard({ question }: { question: string }) {
  return (
    <View
      style={[styles.card, { borderLeftColor: TONES.coral.left }]}
      wrap={false}
    >
      <Text style={styles.cardText}>{question}</Text>
      <View style={styles.answerRow}>
        <Text style={styles.answerHint}>Your answer</Text>
        <View style={styles.answerLine} />
      </View>
    </View>
  );
}

export function ClientSummaryPdf({ summary }: { summary: ClientSummary }) {
  // Keep each card comfortably smaller than a page so a long list never
  // forces a card to split across pages.
  const deliverChunks: ClientSummary["deliver"][] = [];
  for (let index = 0; index < summary.deliver.length; index += 5) {
    deliverChunks.push(summary.deliver.slice(index, index + 5));
  }

  return (
    <Document
      title={summaryDocumentTitle(summary.projectTitle)}
      author={summary.preparedBy || "BriefReady"}
      subject="A plain-language project summary for the client."
      creator="BriefReady"
      producer="BriefReady"
      language="en"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.topBar} fixed />

        <View style={styles.header}>
          <Text style={styles.eyebrow}>Project summary</Text>
          <Text style={styles.title}>{summary.title}</Text>
          <View style={styles.metaRow}>
            {summary.preparedFor ? (
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Prepared for</Text>
                <Text style={styles.metaValue}>{summary.preparedFor}</Text>
              </View>
            ) : null}
            {summary.preparedBy ? (
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Prepared by</Text>
                <Text style={styles.metaValue}>{summary.preparedBy}</Text>
              </View>
            ) : null}
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Date</Text>
              <Text style={styles.metaValue}>{summary.dateLabel}</Text>
            </View>
          </View>
          <View style={styles.rule} />
        </View>

        <View style={styles.glance}>
          <Text style={styles.glanceSentence}>{summary.glance.sentence}</Text>
          {summary.glance.facts.length ? (
            <View style={styles.factsRow} wrap={false}>
              {summary.glance.facts.map((fact, index) => (
                <View
                  key={fact.label}
                  style={[
                    styles.fact,
                    index < summary.glance.facts.length - 1
                      ? styles.factGap
                      : undefined,
                  ]}
                >
                  <Text style={styles.factLabel}>{fact.label}</Text>
                  <Text style={styles.factValue}>{fact.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {summary.agreed.length ? (
          <View style={styles.section}>
            <View wrap={false}>
              <SectionHeading
                tone={TONES.mint}
                symbol="✓"
                title="What we've agreed"
                intro="These are the things we both understand the same way."
              />
              <AgreedCard item={summary.agreed[0]} />
            </View>
            {summary.agreed.slice(1).map((item) => (
              <AgreedCard key={item.id} item={item} />
            ))}
          </View>
        ) : null}

        {summary.needsCheck.length ? (
          <View style={styles.section}>
            <View wrap={false}>
              <SectionHeading
                tone={TONES.amber}
                symbol="!"
                title="A few things to double-check"
                intro="You mentioned these, but one quick detail will help us lock them in."
              />
              <CheckCard item={summary.needsCheck[0]} />
            </View>
            {summary.needsCheck.slice(1).map((item) => (
              <CheckCard key={item.id} item={item} />
            ))}
          </View>
        ) : null}

        {summary.stillNeed.length ? (
          <View style={styles.section}>
            <View wrap={false}>
              <SectionHeading
                tone={TONES.coral}
                symbol="?"
                title="What we still need from you"
                intro="A few decisions are still open. You can answer below or reply by email."
              />
              <QuestionCard question={summary.stillNeed[0].question} />
            </View>
            {summary.stillNeed.slice(1).map((item) => (
              <QuestionCard key={item.id} question={item.question} />
            ))}
          </View>
        ) : null}

        {summary.deliver.length ? (
          <View style={styles.section}>
            <View wrap={false}>
              <SectionHeading
                tone={TONES.cobalt}
                symbol="→"
                title="What you'll receive"
                intro="Here's what we'll hand over when the work is done."
              />
              <View style={styles.deliverCard}>
                {deliverChunks[0].map((item, index) => (
                  <View
                    key={item.id}
                    style={[
                      styles.deliverRow,
                      index === deliverChunks[0].length - 1
                        ? styles.deliverRowLast
                        : undefined,
                    ]}
                  >
                    <View style={styles.deliverTick}>
                      <Text style={styles.deliverTickText}>✓</Text>
                    </View>
                    <Text style={styles.deliverText}>{item.text}</Text>
                  </View>
                ))}
              </View>
            </View>
            {deliverChunks.slice(1).map((chunk, chunkIndex) => (
              <View
                key={chunk[0]?.id || chunkIndex}
                style={[styles.deliverCard, styles.deliverCardGap]}
                wrap={false}
              >
                {chunk.map((item, index) => (
                  <View
                    key={item.id}
                    style={[
                      styles.deliverRow,
                      index === chunk.length - 1
                        ? styles.deliverRowLast
                        : undefined,
                    ]}
                  >
                    <View style={styles.deliverTick}>
                      <Text style={styles.deliverTickText}>✓</Text>
                    </View>
                    <Text style={styles.deliverText}>{item.text}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <View wrap={false}>
            <SectionHeading
              tone={TONES.cobalt}
              symbol="3"
              title="What happens next"
              intro="Three simple steps from here."
            />
            <View style={styles.nextCard}>
              {summary.nextSteps.map((step, index) => (
                <View key={step} style={styles.stepRow}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{index + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
              <View style={styles.approvalRow}>
                <View style={styles.signature}>
                  <Text style={styles.signatureLabel}>Approved by</Text>
                  <View style={styles.signatureLine} />
                </View>
                <View style={[styles.signature, styles.signatureLast]}>
                  <Text style={styles.signatureLabel}>Date</Text>
                  <View style={styles.signatureLine} />
                </View>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.footerRule} fixed />
        <Text style={styles.footerLeft} fixed>
          Prepared with BriefReady
        </Text>
        <Text
          style={styles.footerRight}
          fixed
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
        />
      </Page>
    </Document>
  );
}
