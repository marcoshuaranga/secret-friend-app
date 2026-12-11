@api @RF-20
Feature: My events through the API
  As a participant or organizer
  I want to list the events created and joined from my device
  So that I can go back to them without looking for the link

  Scenario: Created and joined events
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla"
    And "Beto" has created the event "Oficina" with participants "Beto, Eva, Fito"
    And "Ana" has picked the name "Beto" in "Oficina"
    When "Ana" views their events
    Then "Ana" created the events "Navidad"
    And "Ana" joined the events "Oficina" as "Beto"

  Scenario: A new device has no events
    When "Newcomer" views their events
    Then "Newcomer" created the events ""
