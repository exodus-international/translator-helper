Feature: Standard translations

  Each language team keeps the prayers and phrases it always translates the
  same way, and AI translation uses them as written. Every member of the team
  writes the dictionary; people outside the team don't see it.

  @translator
  Scenario: A translator adds a standard translation for their language and edits it
    Given I open the standard translations for Czech
    When I add the standard translation "Glory Be" of "Glory be to the Father." as "Sláva Otci."
    Then the standard translation "Glory Be" should read "Sláva Otci."
    When I change the standard translation "Glory Be" to "Sláva Otci i Synu."
    Then the standard translation "Glory Be" should read "Sláva Otci i Synu."

  @reviewer @business-critical
  Scenario: A team member doesn't see another language's standard translations
    When I open the standard translations
    Then I should be able to choose "Slovak" but not "Czech"

  @translator @stubbed
  Scenario: AI translation writes a standard translation as the team keeps it
    Given I open the standard translations for Czech
    And I add the standard translation "Morning heading" of "Morning Reflection" as "Ranní zamyšlení"
    And I open "Day 45 - Midpoint Reflection" in Czech
    And the translation has been started
    When I ask the AI to translate
    Then the translation should read "## Ranní zamyšlení"

  @reviewer
  Scenario: Moving a project's entry to all projects replaces the general one it clashes with
    Given I open the standard translations for Croatian
    And I add the standard translation "Peace, general" of "Peace be with you." as "Mir s tobom."
    And I add the standard translation "Peace, project" of "Peace be with you." as "Mir s vama." only for "Exodus90 2026"
    When I move the standard translation "Peace, project" to all projects, keeping it over "Mir s tobom."
    Then the standard translation "Peace, project" should apply to "All projects"
    And there should be no standard translation "Peace, general"

  @reviewer
  Scenario: A deleted standard translation is gone after a reload
    Given I open the standard translations for Croatian
    And I add the standard translation "Hail Mary" of "Hail Mary, full of grace." as "Zdravo Marijo, milosti puna."
    When I delete the standard translation "Hail Mary"
    Then there should be no standard translation "Hail Mary"
    When I reload the page
    Then there should be no standard translation "Hail Mary"

  # The editor scenarios below each keep their own document, and an entry only
  # that document's source holds.

  @translator @business-critical
  Scenario: Text selected in the source becomes a standard translation the document uses
    Given I open "Day 3 - Fasting and Freedom" in Slovak
    And the translation has been started
    And I write "# Deň 3 - Pôst a sloboda" as the translation
    When I select "Day 3 - Fasting and Freedom" in the source and add it as a standard translation
    Then the new entry should start from "Day 3 - Fasting and Freedom" and "Deň 3 - Pôst a sloboda"
    When I save the new entry as "Day 3 title"
    Then the document should list "Day 3 title" as "Used"

  @translator @business-critical
  Scenario: Applying the standard texts from the panel is kept once saved
    Given I open the standard translations for Czech
    And I add the standard translation "Day 14 title" of "Day 14 - The Desert" as "Den 14 - Na poušti"
    And I open "Day 14 - The Desert" in Czech
    And the translation has been started
    When I write "# Den 14 - V poušti" as the translation
    Then the document should list "Day 14 title" as "Changed"
    When I apply all standard texts
    Then the translation should read "# Den 14 - Na poušti"
    And the document should list "Day 14 title" as "Used"
    When I save the translation
    Then I should see that my work is saved
    When I reload the page
    Then the translation should read "# Den 14 - Na poušti"

  @translator @business-critical
  Scenario: A blank line too many doesn't hide the standard texts below it
    Given I open the standard translations for Slovak
    And I add the standard translation "Beginning of Lent" of "The Beginning of Lent" as "Začiatok pôstneho obdobia"
    And I add the standard translation "Three practices" of "Three Lenten Practices" as "Tri pôstne cvičenia"
    And I open "Ash Wednesday Reflection" in Slovak
    And the translation has been started
    When I write this as the translation:
      """
      # Zamyslenie na Popolcovú stredu


      > „Pamätaj, že prach si a na prach sa obrátiš.“ — Genezis 3:19

      ## Začiatok pôstneho obdobia

      Dnes vstupujeme do svätého pôstneho obdobia: 40 dní modlitby, pôstu a almužny, ktoré nás pripravujú na Veľkú noc.

      ### Tri pôstne cvičenia
      """
    Then the document should list "Beginning of Lent" as "Used"
    And the document should list "Three practices" as "Used"

  @translator
  Scenario: The card on a changed text writes the standard text in, and one undo takes it back
    Given I open the standard translations for Czech
    And I add the standard translation "First Friday" of "Friday of the First Week" as "Pátek prvního týdne postního"
    And I open "Friday of the First Week" in Czech
    And the translation has been started
    When I write "# Pátek prvního týdne" as the translation
    Then the document should list "First Friday" as "Changed"
    When I use the standard text from the card on "Pátek prvního týdne"
    Then the translation should read "# Pátek prvního týdne postního"
    When I undo in the translation
    Then the translation should not read "postního"

  @admin
  Scenario: A reviewer uses a standard text without first entering edit mode
    Given I open the standard translations for Czech
    And I add the standard translation "Third Sunday" of "Third Sunday of Lent" as "Třetí neděle postní doby"
    And I open "Third Sunday of Lent" in Czech
    Then its status should be "PENDING_REVIEW"
    And the document should list "Third Sunday" as "Changed"
    When I use the standard text of "Third Sunday"
    Then the translation should read "# Třetí neděle postní doby"

  @translator
  Scenario: An approved translation lists its standard translations but can't be changed by them
    Given I open the standard translations for Czech
    And I add the standard translation "Beginning of Lent" of "The Beginning of Lent" as "Začátek svatého postního období"
    When I open "Ash Wednesday Reflection" in Czech
    Then its status should be "APPROVED"
    And the document should list "Beginning of Lent" as "Changed"
    And using standard texts should not be offered
