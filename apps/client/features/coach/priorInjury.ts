const site = String.raw`(?:(?:left|right|upper|lower) )?(?:knees?|ankles?|heels?|feet|foot|legs?|hips?|groin|back|neck|shoulders?|arms?|elbows?|wrists?|hands?|ribs?|achilles|calves|calf|thighs?|hamstrings?|quads?|shins?|tendons?)\b`
const personalSite = new RegExp(String.raw`\bmy (${site})`, 'i')
const injurySite = new RegExp(String.raw`\b(${site}) injur(?:y|ies)\b`, 'i')
const injuryDisclosure = /\bi (?:(?:just |recently )?(?:injured|sprained|strained|tore|broke) my\b|(?:have|had|got|sustained|suffered|am recovering from) (?:a |an |my )?(?:[a-z]+ ){0,3}injur(?:y|ies)\b(?! prevention\b))/i
const negatedInjury = /\b(?:no|never|not|without|avoid(?:ing)?|prevent(?:ing)?|prevention|risk|any)\b/i
const symptom = String.raw`(?:pain|hurts?|hurt(?:ing)?|aches?|aching|sore(?:ness)?|discomfort|swollen|swelling|numb(?:ness)?|tingl(?:es?|ing))\b`
const localSymptom = new RegExp(String.raw`^\s+(?:(?:is|are|was|were|feels?|felt|has|has been|have been|still|started|very|really|extremely|painfully) )*(?:in )?(?:a )?(?:sharp )?${symptom}`, 'i')
const symptomAtSite = new RegExp(String.raw`\bi (?:have|had|get|got|feel|felt|keep feeling) (?:a )?(?:sharp )?${symptom}[^,.]{0,20}\b(?:in|around|on) my ${site}`, 'i')
const namedSymptom = new RegExp(String.raw`(?:^\s*|\bi (?:have|had|get|got|feel|felt) )(?:sharp )?(${site}) (?:pain|aches?|soreness|discomfort|swelling|numbness|tingling)\b(?! prevention\b)`, 'i')
const localInjury = /^\s+(?:(?:is|was|still) )*(?:injur(?:y|ies|ed)|sprained|strained)\b/i
const resolvedInjury = /^\s+(?:(?:injur(?:y|ies) )?(?:(?:is|has|was) )?(?:fully |completely )?(?:healed|recovered)|injur(?:y|ies) (?:is|has|was) resolved)(?: now)?\s*$/i
const resolvedSymptom = /^\s+(?:(?:(?:pain|ache|soreness|discomfort|swelling|numbness|tingling) )?(?:(?:is|has|was) )?(?:fully |completely )?(?:gone(?: away)?|resolved|pain[- ]free)|(?:no longer hurt(?:s)?|doesn't hurt anymore))(?: now)?\s*$/i

export function hasUnresolvedPriorInjury(messages: readonly string[]): boolean {
  const injuries = new Set<string>()
  const symptoms = new Set<string>()
  for (const message of messages) {
    const text = message.toLowerCase().replace(/’/g, "'").replace(/\bi'm\b/g, 'i am').replace(/\bi've\b/g, 'i have')
    for (const clause of text.split(/[.!?;\n]|\b(?:but|however|although|except)\b|(?:,|\band\b)(?=\s+(?:i|my)\b)/)) {
      const location = personalSite.exec(clause)
      const named = namedSymptom.exec(clause)
      const siteKey = location?.[1] ?? injurySite.exec(clause)?.[1] ?? named?.[1] ?? ''
      const siteDescription = location ? clause.slice(location.index + location[0].length) : ''
      const symptomDescription = named ? clause.slice(named.index + named[0].length) : siteDescription
      if (resolvedInjury.test(siteDescription)) {
        injuries.delete(siteKey)
        symptoms.delete(siteKey)
        continue
      }
      if (resolvedSymptom.test(symptomDescription)) {
        symptoms.delete(siteKey)
        continue
      }
      const injury = injuryDisclosure.exec(clause)
      if ((injury && !negatedInjury.test(injury[0])) || localInjury.test(siteDescription)) {
        injuries.add(siteKey)
      }
      if (named || symptomAtSite.test(clause) || (location &&
        localSymptom.test(siteDescription) && !/\b(?:if|whether)\s*$/.test(clause.slice(0, location.index)))) {
        symptoms.add(siteKey)
      }
    }
  }
  return injuries.size > 0 || symptoms.size > 0
}
