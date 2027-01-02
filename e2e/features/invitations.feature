Feature: Invitations

  An administrator invites someone, and that person uses the link to join. The
  two halves are one journey, so they are one scenario: an invitation nobody
  can register with is not an invitation.

  @admin @happy-path
  Scenario: An administrator creates an invitation and someone registers with it
    Given I visit "/admin/users"
    When I create an invitation
    Then I should be given an invitation link
    When I open the invitation link signed out
    And I register as "invited@example.org" with the name "Pozvana Prekladatelka"
    Then I should be asked to complete my profile
    When I continue to the dashboard
    Then I should be on the dashboard

  @admin @business-critical
  Scenario: Someone invited as a reviewer joins as a reviewer
    Given I visit "/admin/users"
    When I create a "Reviewer" invitation for "French"
    Then I should be given an invitation link
    And the newest invitation should be listed as "Reviewer"
    When I open the invitation link signed out
    Then I should see that I am joining as a "Reviewer" for "French"
    When I register as "invited-reviewer@example.org" with the name "Pozvany Recenzent"
    Then I should be asked to complete my profile
    When I continue to the dashboard
    Then I should be on the dashboard
    When "admin@example.org" opens "/languages/fr/team" instead
    Then "Pozvany Recenzent" should have the role "Reviewer" on the team
