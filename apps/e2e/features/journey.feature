Feature: Full journey in the browser
  As a group of friends on their phones
  We want to create an event, pick our names and reveal our secret friends
  So that the whole flow works end to end in a real browser against the real Worker

  @cost @api
  Scenario: Pages are static and only the API runs the Worker
    Then the pages "/, /nuevo, /e, /admin" are served without running the Worker
    And "/api/health" is answered by the Worker

  @RF-3 @ui
  Scenario: The organizer copies the event link
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    When Ana copies the event link
    Then the clipboard contains the event link

  @RF-1 @RF-4 @RF-7 @RF-10 @ui @smoke
  Scenario: Swiping down spins the roulette and reveals a secret friend
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Ana has picked the name "Ana"
    When Ana swipes down on the roulette
    Then the roulette celebrates with confetti and vibration and announces the result
    And Ana sees whom to give a gift to, and it is not Ana

  @RF-14 @ui
  Scenario: Reopening the link shows the same result without the roulette
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Ana has picked the name "Ana"
    And Ana has spun the roulette
    When Ana reopens the event link
    Then Ana sees the same result without the roulette

  @RF-5 @ui
  Scenario: A picked name is shown as taken on another phone
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Ana has picked the name "Ana"
    When Beto opens the event link
    Then Beto sees the name "Ana" as taken

  @RF-7 @ui
  Scenario: The spin button is an alternative to the swipe
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Beto has picked the name "Beto"
    When Beto presses the spin button
    Then Beto sees the result of the draw, and it is not Beto

  @RF-17 @ui
  Scenario: The panel shows who has picked a name
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Beto has picked the name "Beto"
    When Ana opens the organizer panel from the home page
    Then the panel shows "Beto" as "picked the name"

  @RF-18 @ui
  Scenario: The organizer releases a name from the panel
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Beto has picked the name "Beto"
    And Ana has opened the organizer panel from the home page
    When Ana releases the name of "Beto"
    Then the panel shows "Beto" as "available"

  @RF-21 @ui
  Scenario: A new phone is asked for the organizer password
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    When Ana opens the organizer panel on another phone
    Then Ana is asked for the organizer password

  @RF-21 @ui
  Scenario: The right password opens the organizer panel on another phone
    Given Ana has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"
    And Ana has opened the organizer panel on another phone
    When Ana enters the password "secreto123"
    Then Ana sees the organizer panel of "Navidad"
