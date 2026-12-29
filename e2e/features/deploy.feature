Feature: Deploy

  Deploying is how a finished translation leaves the app: it is committed to
  the content repository, and a pull request is opened and merged. About a third of users
  ever do it, which ranks it low on usage, yet it is the one step that
  delivers the product's output, so a break here stops everything shipping.

  The GitHub calls are answered by a local stand-in. No pull request is ever
  opened and nothing leaves the machine.

  @admin @business-critical @stubbed
  Scenario: Deploying an approved translation opens and merges a pull request
    Given I open "Day 2 - Discipline of Prayer" in Czech
    Then its status should be "APPROVED"
    When I deploy the translation
    Then I should see that the pull request was merged
    And its status should be "DEPLOYED"
    When I reload the page
    Then the document should link to pull request 42
    And the pull request should show as merged

  @translator @business-critical
  Scenario: A translator is not offered deploy
    Given I open "Day 1 - The Call" in Slovak
    Then its status should be "APPROVED"
    When I look at the status actions
    Then deploying should not be offered

  @manager @business-critical @stubbed
  Scenario: A language manager who is not an administrator deploys and takes it back
    Given I open "Ash Wednesday Reflection" in German
    When I dismiss the comment mentioning "liturgical calendar"
    Then the comment mentioning "liturgical calendar" should be resolved
    When I approve the translation
    Then its status should be "APPROVED"
    When I deploy the translation
    Then I should see that the pull request was merged
    And its status should be "DEPLOYED"
    When I reload the page
    And I revoke the deployment
    Then its status should be "APPROVED"
    When I reload the page
    Then its status should be "APPROVED"

  @translator @business-critical
  Scenario: A translator cannot take a deployed translation back
    Given I open "Field Guide: Prayer Methods" in Slovak
    Then its status should be "DEPLOYED"
    And I should not be able to change its status
