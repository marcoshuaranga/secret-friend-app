@api @RF-17 @RF-18 @RF-19
Feature: Manage the event through the API
  As an organizer
  I want to follow the event, release names and edit or delete it
  So that I can fix mistakes without ever seeing an assignment

  Background:
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla"
    And "Beto" has picked the name "Beto" in "Navidad"
    And "Beto" has already seen the result in "Navidad"

  @RF-17 @privacy
  Scenario: The panel shows who picked a name and who saw the result, without assignments
    When "Ana" opens the panel of "Navidad"
    Then the response is 200
    And the panel shows "Beto" as having picked the name and seen the result
    And the panel shows "Carla" as available
    And the response contains no assignments

  @RF-16
  Scenario: Only an administrator sees the panel
    When "Beto" opens the panel of "Navidad"
    Then the response is 401 with the error "UNAUTHORIZED"

  @RF-18 @RF-22
  Scenario: Releasing a name lets it be picked again from another device, and spun again
    When "Ana" releases the name "Beto" in "Navidad"
    Then the response is 204
    And "New Beto" can pick the name "Beto" in "Navidad"
    And the result of "New Beto" in "Navidad" is new

  @RF-19
  Scenario: Editing the event details
    When "Ana" changes the name of "Navidad" to "Navidad 2026" with budget "30 USD"
    Then the response is 204
    And on opening "Navidad", the event is named "Navidad 2026" with budget "30 USD"

  @RF-19
  Scenario: Deleting the event
    When "Ana" deletes "Navidad"
    Then the response is 204
    And "Beto" can no longer find "Navidad"
