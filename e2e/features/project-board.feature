Feature: Project board

  The board shows a project's documents by status, and moving a card moves the
  document. A card that lands without changing anything looks like it worked,
  so both the move and the refusal are checked after the board reloads.

  Both scenarios use the same document, and run in order: the refused move
  leaves it where the allowed one starts.

  @translator
  Scenario: Someone outside the language's team is told why a card stays
    Given I open the "exodus90" board in "hr"
    When I drag "Day 2 - Discipline of Prayer" from "IN_PROGRESS" to "PENDING_REVIEW"
    Then I should be told "You are not on this language's team"
    And the card "Day 2 - Discipline of Prayer" should be in "IN_PROGRESS"

  @reviewer
  Scenario: A team member moves a document by dragging its card
    Given I open the "exodus90" board in "hr"
    When I drag "Day 2 - Discipline of Prayer" from "IN_PROGRESS" to "PENDING_REVIEW"
    Then the card "Day 2 - Discipline of Prayer" should be in "PENDING_REVIEW"
