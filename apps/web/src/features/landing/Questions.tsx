const QUESTIONS = [
  {
    question: 'Is it free?',
    answer: 'Yes. You can add up to 500 pieces and ask for outfits 20 times a day.',
  },
  {
    question: 'Do I have to photograph everything first?',
    answer:
      'No. Start with what you wear most. For the first outfit you need one pair of shoes, plus a top and a bottom, or one full piece such as a saree or a dress.',
  },
  {
    question: 'Does it know Indian clothes?',
    answer:
      'Yes. Sarees, lehengas, sherwanis, kurtas, Nehru jackets, juttis and kolhapuris each have their own category, and it knows a haldi from a reception.',
  },
  {
    question: 'Who can see my photos?',
    answer:
      'Only you see them in WearCircle. They are stored with Cloudinary, and OpenAI reads each one to describe the clothes. It does not train its models on them.',
  },
  {
    question: 'What if it gets something wrong?',
    answer:
      'Open the piece and correct it. From then on your version counts, and the AI never overwrites it.',
  },
];

export function Questions() {
  return (
    <section className="questions" aria-labelledby="questions-heading">
      <h2 id="questions-heading" className="display">
        Before you start
      </h2>
      <div>
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} name="questions">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
